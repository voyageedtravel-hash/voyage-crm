const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const jwt = require("jsonwebtoken");

// ─── JWT secret: must be set in env. Warn loudly if using insecure default. ───
const JWT_SECRET = process.env.JWT_SECRET || "VE_SECRET_CHANGE_THIS";
if (JWT_SECRET === "VE_SECRET_CHANGE_THIS") {
  console.warn("⚠️  SECURITY: JWT_SECRET env var is not set — using insecure default. Set JWT_SECRET on Render before going to production!");
}

const app = express();

// ─── CORS: restrict to our own domains (was wide-open before) ───
const ALLOWED_ORIGINS = [
  "https://voyage-ed.com",
  "https://www.voyage-ed.com",
  "https://voyageedtravel-hash.netlify.app",
  "https://remarkable-horse-c2fed5.netlify.app", // CRM frontend
];
app.use(cors({
  origin: function (origin, cb) {
    // allow same-origin / server-to-server (no origin header) and whitelisted browsers
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
    return cb(null, false);
  },
  credentials: true,
}));
let compression=null; try{ compression=require("compression"); app.use(compression()); }catch(e){ console.warn("compression not installed — run npm i compression"); }
// AI extract sends attachments (passport/ID scans, e-ticket PDFs) inline as
// base64, so this one route needs a bigger ceiling. Everything else stays at
// 2mb — booking payloads don't need more, and the low cap blocks abuse.
app.use("/api/chat", express.json({ limit: "25mb" }));
app.use("/api/backup/restore", express.json({ limit: "100mb" }));  // whole backup JSON
app.use(express.json({ limit: "2mb" }));

// ─── Basic security headers ───
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// ─── Simple in-memory rate limiter (per IP) for public endpoints ───
function makeRateLimiter(maxPerMin) {
  const store = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of store) { if (now > v.resetAt) store.delete(k); }
  }, 5 * 60 * 1000).unref();
  return function (req, res, next) {
    const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "?")
      .toString().split(",")[0].trim();
    const now = Date.now();
    let rec = store.get(ip);
    if (!rec || now > rec.resetAt) rec = { count: 0, resetAt: now + 60000 };
    rec.count++; store.set(ip, rec);
    if (rec.count > maxPerMin) {
      res.setHeader("Retry-After", Math.ceil((rec.resetAt - now) / 1000));
      return res.status(429).json({ error: "Too many requests. Please wait a moment." });
    }
    next();
  };
}
const publicLimiter = makeRateLimiter(10);  // 10 lead/chat submits per IP per minute

const authRoutes = require("./routes/auth");

// ─── JWT AUTH MIDDLEWARE ──────────────────────────────────────────────────────
const authMiddleware = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ error: "No token provided" });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: "Invalid token" });
  }
};

// ─── START ────────────────────────────────────────────────────────────────────
const start = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI ||
      "mongodb://enquiry_db_user:z0wYXgCQFyGRbrEj@ac-opis1z5-shard-00-00.co5rnd9.mongodb.net:27017,ac-opis1z5-shard-00-01.co5rnd9.mongodb.net:27017,ac-opis1z5-shard-00-02.co5rnd9.mongodb.net:27017/test?ssl=true&replicaSet=atlas-1encph-shard-0&authSource=admin&retryWrites=true&w=majority";

    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 30000,
      socketTimeoutMS: 45000,
    });
    console.log("MongoDB Connected ✅");

    // ─── LMS: Auto-seed the Amadeus QRG on startup ────────────────────────
    // If LMSConfig.qrgText is empty, read the shipped amadeus_qrg.txt
    // from backend/seed/ and store it. Idempotent — once the QRG is
    // in the DB (via this seeder OR an admin uploading a newer file),
    // subsequent restarts skip the seed. Admins can still replace the
    // text any time from the CRM admin panel; we never overwrite their
    // uploaded version.
    try {
      const fs = require("fs");
      const path = require("path");
      const LMSConfigBoot = require("./models/LMSConfig");
      let cfg = await LMSConfigBoot.findById("default");
      if (!cfg) cfg = await LMSConfigBoot.create({ _id: "default" });
      if (!cfg.qrgText || cfg.qrgText.length < 100) {
        const qrgPath = path.join(__dirname, "seed", "amadeus_qrg.txt");
        if (fs.existsSync(qrgPath)) {
          const qrgText = fs.readFileSync(qrgPath, "utf8");
          cfg.qrgText = qrgText;
          cfg.qrgTitle = "Amadeus Quick Reference Guide";
          cfg.qrgUpdatedAt = new Date();
          cfg.qrgUpdatedBy = "auto-seed (startup)";
          await cfg.save();
          console.log(`LMS QRG seeded ✅ (${qrgText.length.toLocaleString()} chars)`);
        } else {
          console.warn("LMS QRG not seeded — seed/amadeus_qrg.txt missing");
        }
      } else {
        console.log(`LMS QRG already loaded (${cfg.qrgText.length.toLocaleString()} chars) — skipping seed`);
      }
    } catch (e) {
      console.warn("LMS QRG seed failed:", e.message);
      // Non-fatal — admin can upload QRG manually from the CRM panel
    }

    // ─── LEAD SCHEMA ──────────────────────────────────────────────────────────
    const leadSchema = new mongoose.Schema({}, { strict: false, timestamps: true });
    const Lead = mongoose.model("Lead", leadSchema);

    // ─── DEAL NUMBER COUNTER ──────────────────────────────────────────────────
    const counterSchema = new mongoose.Schema({ _id: String, seq: Number });
    const Counter = mongoose.model("Counter", counterSchema);

    // ─── TASK SCHEMA (V2) ─────────────────────────────────────────────────────
    // Flexible schema matching the Lead pattern — simple to-dos/reminders,
    // optionally linked to a deal via dealId.
    const taskSchema = new mongoose.Schema({}, { strict: false, timestamps: true });
    const Task = mongoose.model("Task", taskSchema);

    async function getNextDealNumber() {
      const year = new Date().getFullYear();
      const counterId = `deals_${year}`;
      const counter = await Counter.findByIdAndUpdate(
        counterId,
        { $inc: { seq: 1 } },
        { new: true, upsert: true }
      );
      return `VE-${year}-${String(counter.seq).padStart(3, "0")}`;
    }

    // Runs jobs with the same key one after another, so two saves of the same
    // record that arrive together are never checked at the same moment.
    const _queues = new Map();
    function inOrder(key, job) {
      const p = (_queues.get(key) || Promise.resolve()).catch(() => {}).then(job);
      _queues.set(key, p);
      p.catch(() => {}).then(() => { if (_queues.get(key) === p) _queues.delete(key); });
      return p;
    }

    // ─── WEBSITE LEADS ────────────────────────────────────────────────────────
    // One website chat calls us up to three times (form filled, chat started,
    // itinerary sent). Same phone within 7 days and still a new lead = update
    // that lead instead of adding another one.
    const last10 = (p) => String(p || "").replace(/\D/g, "").slice(-10);
    async function _saveWebsiteLead({ name, phone, email, destination, travelDates, source, remarks }) {
      const key = last10(phone);
      if (key.length === 10) {
        const recent = await Lead.find({ websiteLead: true, stage: "New Lead", webPhone: key, createdAt: { $gte: new Date(Date.now() - 7 * 864e5) } }).sort({ _id: -1 }).limit(1);
        const old = recent[0] && recent[0].toObject();
        if (old) {
          const set = { updatedAt: new Date() };
          if (destination && !old.destination) set.destination = destination;
          if (travelDates && !old.travelDates) set.travelDates = travelDates;
          if (email && !old.email) set.email = email;
          if (remarks && !String(old.remarks || "").includes(remarks)) set.remarks = [old.remarks, remarks].filter(Boolean).join("\n");
          await Lead.updateOne({ _id: old._id }, { $set: set, $inc: { _rev: 1 } });
          return old.dealNumber;
        }
      }
      const dealNumber = await getNextDealNumber();
      await new Lead({
        dealNumber,
        clientName: String(name || "Website Enquiry").slice(0, 80), contactNo: String(phone || "").slice(0, 20), email: String(email || "").slice(0, 120),
        destination: String(destination || "").slice(0, 80), travelDates: travelDates || "", remarks: String(remarks || "").slice(0, 2000),
        source: source || "Website", leadSource: "Website", modeOfQuery: "Website",
        stage: "New Lead", status: "Not Actioned", priority: "Normal",
        websiteLead: true, webPhone: key, _savedAt: new Date().toISOString(),
      }).save();
      return dealNumber;
    }
    const saveWebsiteLead = (info) => {
      const key = last10(info.phone);
      return key ? inOrder("web:" + key, () => _saveWebsiteLead(info)) : _saveWebsiteLead(info);
    };

    // Website leads saved before this fix kept name/phone in client.{name,phone},
    // which the CRM does not read, so they showed as "Unknown". Copy them over
    // once. Only fills leads that have no clientName; nothing is overwritten.
    (async () => {
      const broken = await Lead.find({ clientName: { $exists: false }, "client.name": { $exists: true } }).limit(2000).lean();
      for (const l of broken) {
        const c = l.client || {};
        const set = { clientName: c.name || "Website Enquiry" };
        if (!l.contactNo && last10(c.phone).length === 10) set.contactNo = c.phone;
        if (!l.destination && c.destination) set.destination = c.destination;
        if (!l.remarks && l.notes) set.remarks = l.notes;
        if (!l.leadSource) set.leadSource = "Website";
        if (!l.modeOfQuery) set.modeOfQuery = "Website";
        await Lead.updateOne({ _id: l._id, clientName: { $exists: false } }, { $set: set });
      }
      if (broken.length) console.log(`Website leads repaired ✅ (${broken.length})`);
    })().catch((e) => console.warn("Website lead repair failed:", e.message));

    // ─── PUBLIC LEAD CAPTURE (Website AI Chat — no auth) ─────────────────────
    app.post("/api/public/lead", publicLimiter, async (req, res) => {
      try {
        const { name, phone, source, page } = req.body || {};
        if (!name || !phone) return res.status(400).json({ error: "name and phone required" });
        const dealNumber = await saveWebsiteLead({ name: String(name), phone: String(phone), source: source || "Website AI Chat", remarks: page ? `Website page: ${String(page).slice(0, 200)}` : "" });
        res.json({ ok: true, dealNumber });
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // ─── PUBLIC FARE ENQUIRY (Special Blocked Fares 1-click Book) ────────────
    // Fire-and-forget ping from the public /special-fares/ pages when a visitor
    // taps "Book" on a specific fare. Logs the enquiry as a Lead so Vishal can
    // see who's looking at what in the CRM, even if they never actually hit
    // Send on WhatsApp. No auth, rate-limited.
    app.post("/api/public/fare-enquiry", publicLimiter, async (req, res) => {
      try {
        const { slug, sectorIdx, date, fare, channel, ts, ua, ref } = req.body || {};
        const destName = String(slug || "unknown").replace(/-/g, " ");
        const notes = `BLOCKED FARE 1-CLICK ENQUIRY
Destination: ${destName}
Travel date: ${date || "unspecified"}
Fare shown: ${fare ? "₹" + Number(fare).toLocaleString("en-IN") : "FARE ON CALL"}
Channel: ${channel || "whatsapp"}
Sector idx: ${sectorIdx}
Referrer: ${ref || "direct"}
UA: ${(ua || "").slice(0, 200)}
Captured: ${ts || new Date().toISOString()}`;
        const dealNumber = await saveWebsiteLead({
          name: `Special Fares visitor (${destName.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 50)})`, phone: "",
          destination: destName.replace(/\b\w/g, (c) => c.toUpperCase()), travelDates: date ? String(date).slice(0, 40) : "",
          source: "Special Blocked Fares", remarks: notes,
        });
        res.json({ ok: true, dealNumber });
      } catch (err) {
        // Never fail the user's WhatsApp click
        res.json({ ok: false });
      }
    });

    // ─── LEAD ROUTES (PROTECTED) ──────────────────────────────────────────────

    // CREATE deal
    app.post("/api/leads", authMiddleware, async (req, res) => {
      try {
        const dealNumber = req.body.dealNumber || await getNextDealNumber();
        const { _rev, _baseRev, ...fields } = req.body; // a new deal starts its own revision
        const lead = new Lead({ ...fields, dealNumber, createdBy: req.user.id });
        await lead.save();
        res.json(lead);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // READ all deals
    // FIX (real bug, real repo): this had NO projection and NO limit — every
    // full deal document, including base64 file attachments inside dealData,
    // was pulled from MongoDB *and* shipped to the browser on every single
    // dashboard load. That single line was responsible for the bulk of both
    // the "Service-Initiated" (DB read) and "HTTP Responses" (egress to
    // browser) bandwidth on Render. Attachments stay fully available on the
    // single-deal route below; the list view never rendered them anyway.
    app.get("/api/leads", authMiddleware, async (req, res) => {
      try {
        const filter = {};
        if (req.query.status) filter.status = req.query.status;
        if (req.query.search) {
          filter.$or = [
            { "client.name": { $regex: req.query.search, $options: "i" } },
            { "client.destination": { $regex: req.query.search, $options: "i" } },
            { dealNumber: { $regex: req.query.search, $options: "i" } },
          ];
        }
        const limit = Math.min(Number(req.query.limit) || 500, 1000);
        const leads = await Lead.find(filter)
          .select("-dealData.attachments")
          .sort({ _id: -1 })
          .limit(limit);
        res.json(leads);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // READ single deal
    app.get("/api/leads/:id", authMiddleware, async (req, res) => {
      try {
        const lead = await Lead.findById(req.params.id);
        if (!lead) return res.status(404).json({ error: "Deal not found" });
        res.json(lead);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // UPDATE deal — FIX: was missing, every save created duplicate
    app.put("/api/leads/:id", authMiddleware, async (req, res) => {
      try {
        // When the caller is changing the dealNumber (used for regulatory
        // corrections — e.g. an invoice was issued against VE-2026-153 and
        // the underlying deal has to match that number because GST rules
        // don't allow re-issuing the invoice), enforce uniqueness: no two
        // deals can carry the same dealNumber. Without this check a
        // typo at the edit modal would create duplicates that break every
        // Query-ID search downstream.
        if (req.body.dealNumber) {
          const newNum = String(req.body.dealNumber).trim();
          if (newNum) {
            const clash = await Lead.findOne({
              dealNumber: newNum,
              _id: { $ne: req.params.id },
            });
            if (clash) {
              return res.status(409).json({
                error: `Deal number ${newNum} is already used by another deal (${clash.contactName || clash.email || clash._id}). Free that deal first, or pick a different number.`,
              });
            }
          }
        }
        // _rev counts saves. The CRM sends the revision its change was made from
        // (_baseRev); if someone saved in between, answer STALE so the CRM can
        // combine both changes instead of overwriting the other person's work.
        const { _rev, _baseRev, ...fields } = req.body;
        const filter = { _id: req.params.id };
        if (_baseRev !== undefined) filter._rev = Number(_baseRev) ? Number(_baseRev) : { $in: [null, 0] };
        const lead = await inOrder("deal:" + req.params.id, () => Lead.findOneAndUpdate(filter, { $set: { ...fields, updatedAt: new Date() }, $inc: { _rev: 1 } }, { new: true }));
        if (!lead) {
          if (await Lead.exists({ _id: req.params.id })) return res.status(409).json({ code: "STALE", error: "This deal was just changed on another screen. Reload it and try again." });
          return res.status(404).json({ error: "Deal not found" });
        }
        res.json(lead);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // DELETE deal
    app.delete("/api/leads/:id", authMiddleware, async (req, res) => {
      try {
        const lead = await Lead.findByIdAndDelete(req.params.id);
        if (!lead) return res.status(404).json({ error: "Deal not found" });
        res.json({ success: true, message: "Deal deleted" });
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // ─── BOOKS: shared documents (accounts, vendor contacts) ──────────────────
    // Stored as JSON text because vendor names used as keys may contain dots.
    // Older versions go to BookHistory (last 60). Both are in the daily backup.
    const Book = mongoose.model("Book", new mongoose.Schema({ _id: String, json: String, rev: Number, updatedBy: String }, { timestamps: true }));
    const BookHistory = mongoose.model("BookHistory", new mongoose.Schema({ key: String, json: String, rev: Number, reason: String }, { timestamps: true }));
    const BOOK_KEYS = new Set(["accounts", "vendor_notes", "vendors"]);
    const bookOut = (b) => ({ rev: b ? b.rev : 0, data: b ? JSON.parse(b.json) : null, updatedAt: b ? b.updatedAt : null });
    const keepBook = async (key, json, rev, reason) => {
      await BookHistory.create({ key, json, rev, reason });
      const old = await BookHistory.find({ key }).sort({ _id: -1 }).skip(60).select("_id").lean();
      if (old.length) await BookHistory.deleteMany({ _id: { $in: old.map((o) => o._id) } });
    };
    app.get("/api/books/:key", authMiddleware, async (req, res) => {
      try {
        if (!BOOK_KEYS.has(req.params.key)) return res.status(404).json({ error: "Unknown book" });
        res.json(bookOut(await Book.findById(req.params.key)));
      } catch (err) { res.status(500).json({ error: err.message }); }
    });
    app.put("/api/books/:key", authMiddleware, (req, res) => inOrder("book:" + req.params.key, async () => {
      try {
        const key = req.params.key, { data, baseRev, copyOnly, keepOld } = req.body || {};
        if (!BOOK_KEYS.has(key)) return res.status(404).json({ error: "Unknown book" });
        if (!data || typeof data !== "object" || Array.isArray(data)) return res.status(400).json({ error: "data required" });
        const json = JSON.stringify(data);
        if (copyOnly) { await keepBook(key, json, 0, "copy from another device"); return res.json({ ok: true }); }
        const updatedBy = (req.user && (req.user.email || req.user.name)) || "";
        const before = await Book.findById(key).lean();
        const rev = Number(baseRev) || 0;
        if ((before ? before.rev : 0) !== rev) return res.status(409).json(bookOut(before));
        if (before) {
          const lastCopy = await BookHistory.findOne({ key }).sort({ _id: -1 }).select("createdAt").lean();
          if (keepOld || !lastCopy || Date.now() - new Date(lastCopy.createdAt) > 12 * 36e5) await keepBook(key, before.json, before.rev, keepOld ? "before replace" : "regular copy");
          const saved = await Book.findOneAndUpdate({ _id: key, rev }, { $set: { json, updatedBy }, $inc: { rev: 1 } }, { new: true });
          if (!saved) return res.status(409).json(bookOut(await Book.findById(key)));
          return res.json({ rev: saved.rev });
        }
        try { await Book.create({ _id: key, json, rev: 1, updatedBy }); }
        catch (e) { if (e.code === 11000) return res.status(409).json(bookOut(await Book.findById(key))); throw e; }
        res.json({ rev: 1 });
      } catch (err) { res.status(500).json({ error: err.message }); }
    }));

    // ─── TASK ROUTES (V2) ─────────────────────────────────────────────────────
    app.get("/api/tasks", authMiddleware, async (req, res) => {
      try {
        const filter = {};
        if (req.query.dealId) filter.dealId = req.query.dealId;
        const tasks = await Task.find(filter).sort({ dueDate: 1, createdAt: -1 }).limit(500);
        res.json(tasks);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    app.post("/api/tasks", authMiddleware, async (req, res) => {
      try {
        const task = new Task({ ...req.body, done: !!req.body.done, createdBy: req.user?.username || "" });
        await task.save();
        res.status(201).json(task);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    app.put("/api/tasks/:id", authMiddleware, async (req, res) => {
      try {
        const task = await Task.findByIdAndUpdate(
          req.params.id,
          { ...req.body, updatedAt: new Date() },
          { new: true }
        );
        if (!task) return res.status(404).json({ error: "Task not found" });
        res.json(task);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    app.delete("/api/tasks/:id", authMiddleware, async (req, res) => {
      try {
        const task = await Task.findByIdAndDelete(req.params.id);
        if (!task) return res.status(404).json({ error: "Task not found" });
        res.json({ success: true });
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // ─── CHAT LOG ROUTES ──────────────────────────────────────────────────────
    const ChatLog = require("./models/ChatLog");

    // Save chat log (public - no auth needed for website)
    app.post("/api/chatlogs", publicLimiter, async (req, res) => {
      try {
        const log = new ChatLog(req.body);
        await log.save();
        res.json({ success: true });
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // Get all chat logs (protected)
    app.get("/api/chatlogs", authMiddleware, async (req, res) => {
      try {
        const filter = {};
        if (req.query.needsAnswer === "true") filter.needsAnswer = true;
        if (req.query.unanswered === "true") filter.answered = false;
        if (req.query.destination) filter.destination = { $regex: req.query.destination, $options: "i" };

        const logs = await ChatLog.find(filter)
          .sort({ createdAt: -1 })
          .limit(parseInt(req.query.limit) || 200);
        res.json(logs);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // Get conversation sessions (grouped)
    app.get("/api/chatlogs/sessions", authMiddleware, async (req, res) => {
      try {
        const sessions = await ChatLog.aggregate([
          { $group: {
            _id: "$sessionId",
            clientName: { $first: "$clientName" },
            clientPhone: { $first: "$clientPhone" },
            destination: { $first: "$destination" },
            messages: { $sum: 1 },
            leadCaptured: { $max: "$leadCaptured" },
            hasUnanswered: { $max: "$needsAnswer" },
            startTime: { $min: "$createdAt" },
            lastTime: { $max: "$createdAt" }
          }},
          { $sort: { lastTime: -1 } },
          { $limit: 100 }
        ]);
        res.json(sessions);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // Get FAQ suggestions (most common questions)
    app.get("/api/chatlogs/faqs", authMiddleware, async (req, res) => {
      try {
        const faqs = await ChatLog.aggregate([
          { $group: {
            _id: { $toLower: "$question" },
            count: { $sum: 1 },
            answered: { $max: "$answered" },
            lastAnswer: { $last: "$answer" },
            needsAnswer: { $max: "$needsAnswer" }
          }},
          { $sort: { count: -1 } },
          { $limit: 50 }
        ]);
        res.json(faqs);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // Admin adds answer to FAQ (adds to knowledge base)
    app.put("/api/chatlogs/answer", authMiddleware, async (req, res) => {
      try {
        const { question, answer } = req.body;
        await ChatLog.updateMany(
          { question: { $regex: question, $options: "i" } },
          { $set: { adminAnswer: answer, needsAnswer: false, addedToKB: true } }
        );
        res.json({ success: true, message: "Answer saved to knowledge base" });
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // ─── USER MANAGEMENT (admin) ──────────────────────────────────────────────
    const User = require("./models/User");
    // List all users (admin only)
    app.get("/api/users", authMiddleware, async (req, res) => {
      try {
        const users = await User.find({}, "-password").sort({ createdAt: -1 });
        res.json(users);
      } catch (err) { res.status(500).json({ error: err.message }); }
    });
    // Create user (admin only)
    app.post("/api/users", authMiddleware, async (req, res) => {
      try {
        if (req.user.role !== "admin")
          return res.status(403).json({ error: "Only admin can create users" });
        const { email, password, name, role } = req.body;
        if (!email || !password)
          return res.status(400).json({ error: "Email and password required" });
        if (password.length < 6)
          return res.status(400).json({ error: "Password must be at least 6 characters" });
        const existing = await User.findOne({ email });
        if (existing) return res.status(400).json({ error: "User with this email already exists" });
        const bcrypt = require("bcrypt");
        const hashed = await bcrypt.hash(password, 10);
        const user = new User({
          email,
          password: hashed,
          name: name || email.split("@")[0],
          role: role || "agent",
        });
        await user.save();
        const out = user.toObject();
        delete out.password;
        res.json({ success: true, user: out });
      } catch (err) { res.status(500).json({ error: err.message }); }
    });
    // Delete user (admin only)
    app.delete("/api/users/:id", authMiddleware, async (req, res) => {
      try {
        if (req.user.role !== "admin")
          return res.status(403).json({ error: "Only admin can delete users" });
        if (req.params.id === req.user.id)
          return res.status(400).json({ error: "You cannot delete your own account" });
        await User.findByIdAndDelete(req.params.id);
        res.json({ success: true });
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    // ─── LMS — GDS STUDENT LEARNING PORTAL ────────────────────────────────────
    // Separate auth namespace from CRM users: students use their own JWT
    // signed with a different subject (sub="lms") so a student token can
    // never be mistaken for a CRM admin token.  Admin-side (list, create,
    // edit, delete, view-chats, QRG upload) rides the existing
    // authMiddleware — any logged-in CRM user with role 'admin' can manage
    // students.
    const LMSStudent = require("./models/LMSStudent");
    const LMSChat    = require("./models/LMSChat");
    const LMSConfig  = require("./models/LMSConfig");
    const bcryptLms  = require("bcrypt");

    // Student-scoped auth.  Rejects CRM tokens (different sub) so a
    // compromised student token can't accidentally read /api/leads.
    const lmsAuth = (req, res, next) => {
      const token = req.headers.authorization?.split(" ")[1];
      if (!token) return res.status(401).json({ error: "Login required" });
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded.sub !== "lms") return res.status(401).json({ error: "Not a student token" });
        req.student = decoded;
        next();
      } catch {
        res.status(401).json({ error: "Session expired — please log in again" });
      }
    };

    // Rate limits — students chat a lot more than CRM users search, and
    // the full QRG is expensive to send per call, so we gate hard.
    const lmsChatLimiter = makeRateLimiter(6);   // 6 chat calls per minute
    const lmsLoginLimiter = makeRateLimiter(10); // 10 login attempts per minute

    // Helper — fetch (and lazily create) the singleton LMSConfig doc so
    // first-run doesn't blow up before the admin has uploaded a QRG.
    async function getLmsConfig() {
      let cfg = await LMSConfig.findById("default");
      if (!cfg) cfg = await LMSConfig.create({ _id: "default" });
      return cfg;
    }

    // ── Student endpoints ──
    app.post("/api/lms/login", lmsLoginLimiter, async (req, res) => {
      try {
        const { username, password } = req.body || {};
        if (!username || !password) return res.status(400).json({ error: "Username aur password dono bharna zaroori hai" });
        const student = await LMSStudent.findOne({ username: String(username).toLowerCase().trim() });
        if (!student) return res.status(401).json({ error: "Galat username ya password" });
        if (student.status !== "active") return res.status(403).json({ error: "Account suspended hai. Trainer se baat karo." });
        if (student.expiresOn && student.expiresOn < new Date()) {
          return res.status(403).json({ error: "Access period khatam ho gaya. Trainer se renew karwao." });
        }
        const ok = await bcryptLms.compare(password, student.password);
        if (!ok) return res.status(401).json({ error: "Galat username ya password" });
        student.lastLoginAt = new Date();
        student.loginCount = (student.loginCount || 0) + 1;
        await student.save();
        const token = jwt.sign({ sub: "lms", id: student._id.toString(), username: student.username }, JWT_SECRET, { expiresIn: "30d" });
        res.json({
          token,
          student: {
            id: student._id, name: student.name, username: student.username,
            batchName: student.batchName, course: student.course,
          },
        });
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    app.get("/api/lms/me", lmsAuth, async (req, res) => {
      try {
        const s = await LMSStudent.findById(req.student.id, "-password");
        if (!s) return res.status(404).json({ error: "Account not found" });
        const cfg = await getLmsConfig();
        res.json({
          student: s,
          welcomeMsg: cfg.welcomeMsg,
          qrgTitle: cfg.qrgTitle,
          qrgReady: Boolean(cfg.qrgText && cfg.qrgText.length > 100),
        });
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    // Student asks the AI tutor a question.  Uses Anthropic directly
    // (not the public /api/chat proxy) because:
    //  - we need the FULL QRG in the system prompt (can be 300 KB+),
    //    which exceeds the 6000-char cap on /api/chat
    //  - we want per-student rate limiting + logging, not per-IP
    //  - we want to log the Q&A to LMSChat for history and audit
    app.post("/api/lms/chat", lmsAuth, lmsChatLimiter, async (req, res) => {
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) return res.status(500).json({ error: "AI tutor abhi configure nahi hua — admin ko batao" });
      const question = String(req.body.question || "").trim();
      if (!question) return res.status(400).json({ error: "Question khali hai" });
      if (question.length > 2000) return res.status(400).json({ error: "Question bahut lamba hai — 2000 characters tak chalega" });

      try {
        const cfg = await getLmsConfig();
        if (!cfg.qrgText || cfg.qrgText.length < 100) {
          return res.status(503).json({ error: "QRG abhi upload nahi hua — admin ko batao" });
        }

        // Per-student daily cap — stops a single student burning the
        // whole Anthropic quota in one sitting.
        const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
        const todayCount = await LMSChat.countDocuments({ studentId: req.student.id, createdAt: { $gte: todayStart } });
        if (todayCount >= (cfg.dailyLimit || 50)) {
          return res.status(429).json({ error: `Aaj ka daily limit (${cfg.dailyLimit}) pura ho gaya. Kal se phir try karo.` });
        }

        // System prompt pins the AI to the QRG and to the student's
        // level — very important: students must not be given answers
        // outside the QRG scope because they'll get marked wrong on
        // Amadeus exams for "features" that don't exist in the course.
        const systemPrompt = `You are the official Amadeus GDS AI Tutor for Voyage-Ed Travels' GDS training students.

ROLE: Teach from the attached Quick Reference Guide (QRG) ONLY. If a question falls outside the QRG, tell the student honestly: "Ye topic QRG mein cover nahi hua hai — apne trainer Vishal Sir ya Sahitya Sir se puch lo."

LANGUAGE: Match the student's language. They write in Hindi, English, or Hinglish — reply in the same mix. Keep it natural, conversational, like a patient senior at the training institute. Use "tum"/"aap" consistently per the student's tone.

TEACHING STYLE:
  - Give the EXACT Amadeus command (cryptic entry) when relevant, in its exact format
  - Follow with a 1-2 line plain-language explanation of what each piece does
  - Give a worked EXAMPLE with real codes (DEL, BOM, JFK, AI, EK etc.)
  - If multiple commands do similar things, list them in a short table
  - Keep answers tight — students are referring to this between practice sessions
  - Use markdown sparingly: backticks for commands, **bold** for key terms, short bullets

NEVER:
  - Invent commands not in the QRG
  - Give answers for Sabre, Galileo, or Worldspan (different GDS)
  - Encourage test cheating ("here's the exam answer")

The QRG content follows. Treat it as your single source of truth.

────────────── QRG: ${cfg.qrgTitle} ──────────────

${cfg.qrgText}

────────────── END OF QRG ──────────────`;

        const startedAt = Date.now();
        const r = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: cfg.tutorModel || "claude-sonnet-4-6",
            max_tokens: 1500,
            system: systemPrompt,
            messages: [{ role: "user", content: question }],
          }),
        });
        const data = await r.json();
        const latencyMs = Date.now() - startedAt;
        if (!r.ok) {
          return res.status(r.status).json({ error: data.error?.message || "AI call failed" });
        }
        const answer = (data.content || []).map(c => c.text || "").join("").trim();
        if (!answer) return res.status(500).json({ error: "AI ne khaali jawab diya — phir se try karo" });

        // Log the Q&A.  Fire-and-forget — don't block the response if DB is slow.
        LMSChat.create({
          studentId: req.student.id,
          username: req.student.username,
          question, answer,
          model: cfg.tutorModel || "claude-sonnet-4-6",
          latencyMs,
        }).catch(e => console.error("LMSChat log failed:", e.message));
        LMSStudent.findByIdAndUpdate(req.student.id, { $inc: { chatCount: 1 } }).catch(() => {});

        res.json({ answer, latencyMs, dailyUsed: todayCount + 1, dailyLimit: cfg.dailyLimit || 50 });
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    app.get("/api/lms/chats", lmsAuth, async (req, res) => {
      try {
        const limit = Math.min(Number(req.query.limit) || 50, 200);
        const chats = await LMSChat.find({ studentId: req.student.id }).sort({ createdAt: -1 }).limit(limit);
        res.json(chats);
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    // Student marks an answer helpful / unhelpful — gives Vishal signal
    // on where the AI is getting things wrong.
    app.patch("/api/lms/chats/:id/feedback", lmsAuth, async (req, res) => {
      try {
        const { helpful } = req.body || {};
        if (!["yes", "no", ""].includes(helpful)) return res.status(400).json({ error: "Invalid feedback" });
        const chat = await LMSChat.findOneAndUpdate(
          { _id: req.params.id, studentId: req.student.id },  // scoped to this student only
          { helpful },
          { new: true }
        );
        if (!chat) return res.status(404).json({ error: "Not found" });
        res.json({ ok: true });
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    // ── Admin endpoints (CRM-side management) ──
    // All of these use authMiddleware and gate on role === 'admin'.
    const requireAdmin = (req, res, next) => {
      if (req.user?.role !== "admin") return res.status(403).json({ error: "Only admin can manage students" });
      next();
    };

    app.get("/api/admin/lms/students", authMiddleware, requireAdmin, async (req, res) => {
      try {
        const q = String(req.query.q || "").trim().toLowerCase();
        const filter = q ? {
          $or: [
            { username: { $regex: q, $options: "i" } },
            { name: { $regex: q, $options: "i" } },
            { email: { $regex: q, $options: "i" } },
            { batchName: { $regex: q, $options: "i" } },
            { college: { $regex: q, $options: "i" } },
          ]
        } : {};
        const students = await LMSStudent.find(filter, "-password").sort({ createdAt: -1 }).limit(500);
        res.json(students);
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    app.post("/api/admin/lms/students", authMiddleware, requireAdmin, async (req, res) => {
      try {
        const { username, password, name, email, phone, batchName, college, course, expiresOn } = req.body || {};
        if (!username || !password || !name) return res.status(400).json({ error: "Username, password and name are required" });
        if (password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });
        const uname = String(username).toLowerCase().trim();
        const existing = await LMSStudent.findOne({ username: uname });
        if (existing) return res.status(409).json({ error: `Username '${uname}' already taken` });
        const hashed = await bcryptLms.hash(password, 10);
        const student = await LMSStudent.create({
          username: uname, password: hashed, name: name.trim(),
          email: (email || "").trim(), phone: (phone || "").trim(),
          batchName: (batchName || "").trim(), college: (college || "").trim(),
          course: (course || "Amadeus GDS").trim(),
          expiresOn: expiresOn || undefined,
          createdBy: req.user.email || "",
        });
        const out = student.toObject(); delete out.password;
        res.json({ success: true, student: out });
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    app.patch("/api/admin/lms/students/:id", authMiddleware, requireAdmin, async (req, res) => {
      try {
        const patch = { ...req.body };
        delete patch._id; delete patch.chatCount; delete patch.loginCount;
        // If a new password is provided, hash it; otherwise leave password untouched.
        if (patch.password) {
          if (patch.password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });
          patch.password = await bcryptLms.hash(patch.password, 10);
        } else {
          delete patch.password;
        }
        if (patch.username) {
          patch.username = String(patch.username).toLowerCase().trim();
          const clash = await LMSStudent.findOne({ username: patch.username, _id: { $ne: req.params.id } });
          if (clash) return res.status(409).json({ error: `Username '${patch.username}' already taken` });
        }
        const student = await LMSStudent.findByIdAndUpdate(req.params.id, patch, { new: true, select: "-password" });
        if (!student) return res.status(404).json({ error: "Student not found" });
        res.json({ success: true, student });
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    app.delete("/api/admin/lms/students/:id", authMiddleware, requireAdmin, async (req, res) => {
      try {
        await LMSStudent.findByIdAndDelete(req.params.id);
        // Also wipe chat history so GDPR-style requests are honoured.
        await LMSChat.deleteMany({ studentId: req.params.id });
        res.json({ success: true });
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    app.get("/api/admin/lms/students/:id/chats", authMiddleware, requireAdmin, async (req, res) => {
      try {
        const chats = await LMSChat.find({ studentId: req.params.id }).sort({ createdAt: -1 }).limit(500);
        res.json(chats);
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    // QRG management — one GET (read current), one PUT (replace).
    // The QRG is held as plain text in LMSConfig; admin uploads the
    // extracted text from the PDF.  Extraction happens client-side
    // (or in the CRM) to keep the backend simple — this endpoint just
    // takes text in and stores it.
    app.get("/api/admin/lms/qrg", authMiddleware, requireAdmin, async (req, res) => {
      try {
        const cfg = await getLmsConfig();
        res.json({
          qrgTitle: cfg.qrgTitle,
          qrgTextLength: (cfg.qrgText || "").length,
          qrgUpdatedAt: cfg.qrgUpdatedAt,
          qrgUpdatedBy: cfg.qrgUpdatedBy,
          welcomeMsg: cfg.welcomeMsg,
          tutorModel: cfg.tutorModel,
          dailyLimit: cfg.dailyLimit,
          // Return a preview only so the response isn't massive.
          qrgPreview: (cfg.qrgText || "").slice(0, 2000),
        });
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    app.put("/api/admin/lms/qrg", authMiddleware, requireAdmin, async (req, res) => {
      try {
        const { qrgText, qrgTitle, welcomeMsg, tutorModel, dailyLimit } = req.body || {};
        const cfg = await getLmsConfig();
        if (typeof qrgText === "string") {
          cfg.qrgText = qrgText;
          cfg.qrgUpdatedAt = new Date();
          cfg.qrgUpdatedBy = req.user.email || "";
        }
        if (typeof qrgTitle === "string") cfg.qrgTitle = qrgTitle;
        if (typeof welcomeMsg === "string") cfg.welcomeMsg = welcomeMsg;
        if (typeof tutorModel === "string") cfg.tutorModel = tutorModel;
        if (typeof dailyLimit === "number") cfg.dailyLimit = dailyLimit;
        await cfg.save();
        res.json({ success: true, qrgTextLength: cfg.qrgText.length });
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    // Admin dashboard counters — one call gives Vishal everything the
    // panel needs to show at a glance.
    app.get("/api/admin/lms/stats", authMiddleware, requireAdmin, async (req, res) => {
      try {
        const [totalStudents, activeStudents, totalChats, todayChats] = await Promise.all([
          LMSStudent.countDocuments(),
          LMSStudent.countDocuments({ status: "active" }),
          LMSChat.countDocuments(),
          LMSChat.countDocuments({ createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) } }),
        ]);
        res.json({ totalStudents, activeStudents, totalChats, todayChats });
      } catch (err) { res.status(500).json({ error: err.message }); }
    });

    // ─── AI CHAT PROXY ────────────────────────────────────────────────────────
    // ── /api/chat hardening: open-proxy abuse band ──
    const chatLimiter = makeRateLimiter(5);              // 5/min per IP
    const _chatDaily = new Map();                        // per-IP daily cap
    const CHAT_DAY_CAP = 80;
    const ALLOWED_MODELS = new Set(["claude-haiku-4-5-20251001","claude-sonnet-4-6"]);
    app.post("/api/chat", chatLimiter, async (req, res) => {
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) return res.status(500).json({ error: "ANTHROPIC_API_KEY not configured" });
      // browser-origin required (curl/bot direct hits blocked)
      const org = req.get("origin") || req.get("referer") || "";
      if (!ALLOWED_ORIGINS.some(o => org.startsWith(o))) {
        return res.status(403).json({ error: "forbidden" });
      }
      // daily cap per IP
      const ip = (req.headers["x-forwarded-for"] || req.ip || "").split(",")[0].trim();
      const day = new Date().toISOString().slice(0, 10);
      const k = ip + "|" + day;
      const used = (_chatDaily.get(k) || 0) + 1;
      if (used > CHAT_DAY_CAP) return res.status(429).json({ error: "daily limit reached" });
      _chatDaily.set(k, used);
      if (_chatDaily.size > 5000) _chatDaily.clear();
      // payload clamps
      const msgs = Array.isArray(req.body.messages) ? req.body.messages.slice(0, 8) : [];
      let imgCount = 0, tooBig = false;
      msgs.forEach(m => { if (Array.isArray(m.content)) m.content.forEach(c => {
        if (c && c.type === "image") { imgCount++; if (c.source && c.source.data && c.source.data.length > 800000) tooBig = true; }
      }); });
      // Backend cap kept generous (~600KB raw / 800KB base64) for detail-heavy
      // fare-sheet screenshots; the frontend compressor targets ~360KB so
      // this is mostly a safety net.
      if (!msgs.length || imgCount > 4 || tooBig) return res.status(400).json({ error: "invalid payload — file too large or too many images" });
      const model = ALLOWED_MODELS.has(req.body.model) ? req.body.model : "claude-haiku-4-5-20251001";
      // Cap exists to stop abuse of this endpoint as an open proxy, but 3000 was
      // far too low for real work — it silently truncated 7+ day AI itineraries
      // mid-generation (client PDFs came out with only 4-6 days). 16000 still
      // bounds cost per call while letting long itineraries finish.
      const maxTok = Math.min(Number(req.body.max_tokens) || 1000, 16000);
      try {
        const r = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model,
            max_tokens: maxTok,
            system: typeof req.body.system === "string" ? req.body.system.slice(0, 6000) : undefined,
            messages: msgs,
          }),
        });
        const data = await r.json();
        res.json(data);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // ─── AUTH ROUTES ──────────────────────────────────────────────────────────
    app.use("/api/auth", authRoutes);

    // ─── PUBLIC WEBHOOK — Website AI → CRM auto-create ──────────────────────
    app.post("/api/leads/webhook", publicLimiter, async (req, res) => {
      try {
        const { clientName, contactNo, destination, email, source, remarks } = req.body;
        if (!clientName && !contactNo) return res.status(400).json({ error: "Name or contact required" });
        const dealNumber = await saveWebsiteLead({ name: clientName, phone: contactNo, email, destination, source: source || "Website AI", remarks });
        res.json({ success: true, dealNumber });
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // ─── HEALTH CHECK ─────────────────────────────────────────────────────────
    app.get("/", (req, res) => res.send("Voyage-Ed CRM Backend v2.0 🚀"));
    
    // ─── SEO CRAWLER (runs twice daily) ──────────────────────────────────────
    const CrawlResult = mongoose.model("CrawlResult", new mongoose.Schema({
      url: String, title: String, description: String, canonical: String,
      hasSchema: Boolean, h1Count: Number, wordCount: Number,
      status: Number, issues: [String], crawledAt: { type: Date, default: Date.now }
    }));

    const KEY_PAGES = [
      "https://voyage-ed.com",
      "https://voyage-ed.com/canada-flights",
      "https://voyage-ed.com/blog",
      "https://voyage-ed.com/travel",
      "https://voyage-ed.com/education",
      "https://voyage-ed.com/bali-packages",
      "https://voyage-ed.com/dubai-abu-dhabi-packages",
      "https://voyage-ed.com/georgia-packages",
      "https://voyage-ed.com/thailand-packages",
      "https://voyage-ed.com/visa"
    ];

    async function crawlSite() {
      console.log("[SEO Crawler] Starting crawl at", new Date().toISOString());
      const results = [];
      for (const url of KEY_PAGES) {
        try {
          const r = await fetch(url, { headers: { "User-Agent": "VoyageEd-SEO-Bot/1.0" }, signal: AbortSignal.timeout(15000) });
          const html = await r.text();
          const issues = [];
          const titleMatch = html.match(/<title[^>]*>(.*?)<\/title>/si);
          const descMatch = html.match(/meta[^>]+name=["']description["'][^>]+content=["']([^"']+)/si) ||
                            html.match(/meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/si);
          const canonMatch = html.match(/rel=["']canonical["'][^>]+href=["']([^"']+)/si) ||
                             html.match(/href=["']([^"']+)["'][^>]+rel=["']canonical["']/si);
          const h1s = (html.match(/<h1[^>]*>/gi) || []).length;
          const hasSchema = html.includes('application/ld+json');
          const title = titleMatch ? titleMatch[1].replace(/<[^>]+>/g,'').trim() : '';
          const desc = descMatch ? descMatch[1].trim() : '';
          const canonical = canonMatch ? canonMatch[1].trim() : '';
          const wordCount = html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().split(' ').length;
          if (!title) issues.push('Missing title');
          if (title.length > 60) issues.push('Title too long ('+title.length+' chars)');
          if (!desc) issues.push('Missing meta description');
          if (desc.length > 160) issues.push('Description too long');
          if (canonical.includes('.html')) issues.push('Canonical has .html');
          if (h1s === 0) issues.push('No H1 tag');
          if (h1s > 1) issues.push('Multiple H1 tags ('+h1s+')');
          if (!hasSchema) issues.push('Missing schema markup');
          if (wordCount < 300) issues.push('Thin content (<300 words)');
          results.push({ url, title, description: desc, canonical, hasSchema, h1Count: h1s, wordCount, status: r.status, issues });
        } catch(e) {
          results.push({ url, title:'', description:'', canonical:'', hasSchema:false, h1Count:0, wordCount:0, status:0, issues:['Crawl failed: '+e.message] });
        }
      }
      // Save to DB (keep last 10 crawls per URL)
      for (const r of results) {
        await CrawlResult.create(r);
        await CrawlResult.deleteMany({ url: r.url, crawledAt: { $lt: new Date(Date.now() - 5*24*60*60*1000) } });
      }
      console.log("[SEO Crawler] Done. Issues found:", results.reduce((s,r) => s + r.issues.length, 0));
      return results;
    }

    // Run crawler twice daily (every 12 hours)
    let crawlInterval = null;
    function startCrawlScheduler() {
      crawlSite().catch(e => console.error("[Crawler]", e.message));
      crawlInterval = setInterval(() => {
        crawlSite().catch(e => console.error("[Crawler]", e.message));
      }, 12 * 60 * 60 * 1000);
    }
    setTimeout(startCrawlScheduler, 30000); // Start 30s after server boot

    // Manual crawl trigger
    app.get("/api/seo/crawl", async (req, res) => {
      try {
        const results = await crawlSite();
        res.json({ crawledAt: new Date(), pages: results.length, totalIssues: results.reduce((s,r)=>s+r.issues.length,0), results });
      } catch(e) { res.status(500).json({ error: e.message }); }
    });

    // Get latest crawl results
    app.get("/api/seo/results", async (req, res) => {
      try {
        const latest = await CrawlResult.aggregate([
          { $sort: { crawledAt: -1 } },
          { $group: { _id: "$url", doc: { $first: "$$ROOT" } } },
          { $replaceRoot: { newRoot: "$doc" } },
          { $sort: { url: 1 } }
        ]);
        const totalIssues = latest.reduce((s,r)=>s+r.issues.length,0);
        res.json({ lastCrawl: latest[0]?.crawledAt, pages: latest.length, totalIssues, results: latest });
      } catch(e) { res.status(500).json({ error: e.message }); }
    });

    
    // ─── LIVE FX RATES (with Voyage-Ed markup) ──────────────────────────────
    // USD/EUR/GBP/NZD/AUD/SGD → +1.50 ; all other currencies → +0.50
    let fxCache = { date: null, rates: null };
    const FX_HIGH = ["USD","EUR","GBP","NZD","AUD","SGD"];
    app.get("/api/fx-rates", async (req, res) => {
      try {
        const today = new Date().toISOString().slice(0,10);
        if (fxCache.date === today && fxCache.rates) {
          return res.json({ date: today, cached: true, rates: fxCache.rates });
        }
        // Free, no-key, mid-market rates (same headline number as Google/xe), base = INR
        const r = await fetch("https://open.er-api.com/v6/latest/INR");
        const data = await r.json();
        if (!data || data.result !== "success" || !data.rates) {
          // Fall back to last good cache if available
          if (fxCache.rates) return res.json({ date: fxCache.date, stale: true, rates: fxCache.rates });
          return res.status(502).json({ error: "FX source unavailable" });
        }
        // data.rates gives INR→foreign. We need foreign→INR = 1 / rate. Then add markup.
        const out = {};
        for (const [cur, perINR] of Object.entries(data.rates)) {
          if (!perINR) continue;
          const inrPerUnit = 1 / perINR;                 // e.g. 1 USD = 95 INR (mid-market)
          const markup = FX_HIGH.includes(cur) ? 1.50 : 0.50;
          out[cur] = Math.round((inrPerUnit + markup) * 100) / 100; // e.g. 96.50
        }
        out.INR = 1;
        fxCache = { date: today, rates: out };
        res.json({ date: today, cached: false, rates: out });
      } catch (e) {
        if (fxCache.rates) return res.json({ date: fxCache.date, stale: true, rates: fxCache.rates });
        res.status(500).json({ error: e.message });
      }
    });

    // ─── Route map (proposal PDF map block) ───────────────────────────
    // Serves an SVG map for the proposal's YOUR ROUTE block. Uses pure JS
    // (d3-geo + topojson-client + world-atlas — NO native modules like
    // sharp) so it can't take down the backend the way an earlier PNG-
    // based version did on Render's free tier. Renders the correct India
    // boundary — full J&K including PoK/Gilgit-Baltistan and Aksai Chin
    // are painted as India, per Survey of India / Constitution of India.
    //
    // GET (not POST) because it's loaded via <img src="…"> in the
    // proposal HTML. Intentionally NOT behind authMiddleware — <img>
    // tags can't carry Authorization headers. Rate limiting is the abuse
    // guard, same as /api/fx-rates. Deterministic output for a given
    // stop list, so we cache by request key.
    let renderRouteMapSvg = null;
    try {
      renderRouteMapSvg = require("./services/route-map").renderRouteMap;
      console.log("✓ route-map service loaded (SVG, correct India boundary)");
    } catch (e) {
      console.warn("⚠️  route-map service failed to load:", e.message, "— /api/route-map will return 503");
    }
    const routeMapCache = new Map();
    const ROUTE_MAP_CACHE_MAX = 200;
    const routeMapLimiter = makeRateLimiter(60);
    app.get("/api/route-map", routeMapLimiter, (req, res) => {
      if (!renderRouteMapSvg) {
        return res.status(503).json({ error: "Map renderer not available" });
      }
      try {
        let stops;
        try { stops = JSON.parse(req.query.stops || "[]"); } catch { stops = null; }
        if (!Array.isArray(stops) || stops.length < 2) {
          return res.status(400).json({ error: "Need at least 2 stops with {name, lat, lng}" });
        }
        for (const s of stops) {
          if (typeof s.lat !== "number" || typeof s.lng !== "number" || !isFinite(s.lat) || !isFinite(s.lng)) {
            return res.status(400).json({ error: "Each stop needs numeric lat/lng" });
          }
        }
        const width = Math.min(1400, Math.max(400, parseInt(req.query.width, 10) || 900));
        const height = Math.min(1400, Math.max(400, parseInt(req.query.height, 10) || 620));
        const key = JSON.stringify({ stops, width, height });
        const hit = routeMapCache.get(key);
        if (hit) {
          res.setHeader("Content-Type", "image/svg+xml");
          res.setHeader("Cache-Control", "public, max-age=86400");
          return res.send(hit);
        }
        const svg = renderRouteMapSvg(stops, { width, height });
        if (routeMapCache.size >= ROUTE_MAP_CACHE_MAX) {
          routeMapCache.delete(routeMapCache.keys().next().value);
        }
        routeMapCache.set(key, svg);
        res.setHeader("Content-Type", "image/svg+xml");
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.send(svg);
      } catch (e) {
        console.error("route-map error:", e.message);
        res.status(500).json({ error: "Could not render map" });
      }
    });

    app.get("/api/version", (req, res) => res.json({ version: "2.6.0-vendor-list", deployed: "2026-12-26", features: ["whatsapp-otp", "role-enum-expanded", "updateOne-reset"] }));

    // Lightweight health check for UptimeRobot-style keep-alive pings so
    // Render's free-tier container does not sleep after 15 min of
    // inactivity (that sleep is what causes "Couldn't load data" on
    // morning opens — cold starts can take 30-60 s). Also doubles as a
    // smoke test for the Mongo connection: readyState 1 means connected,
    // anything else means we would fail on the first real query.
    app.get("/api/health", (req, res) => {
      const mongoReady = require("mongoose").connection.readyState === 1;
      res.status(mongoReady ? 200 : 503).json({
        status: mongoReady ? "ok" : "degraded",
        mongo: mongoReady ? "connected" : "disconnected",
        uptime_s: Math.round(process.uptime()),
        ts: new Date().toISOString(),
      });
    });
    app.get("/health", (req, res) => res.json({ status: "ok", timestamp: new Date() }));

    // ── Backup: routes + daily cron ──
    try {
      const { attachBackupRoutes, startBackupCron } = require("./backup");
      attachBackupRoutes(app, authMiddleware);
      startBackupCron();
    } catch (e) {
      console.warn("[backup] not enabled:", e.message);
    }

    // ─── FEATURE FLAGS (V2 rollout safety net) ─────────────────────────
    // Every V2 module ships behind a flag so we can disable without
    // redeploying if something breaks. See docs/DECISIONS.md ADR-005.
    try {
      const { seedInitialFlags, flagsForUser, setFlag, FeatureFlag } =
        require("./services/feature-flags");

      await seedInitialFlags();
      console.log("[flags] initial catalogue seeded");

      // GET /api/flags — return current flag state for the logged-in user.
      // Called by frontend on load to decide which V2 features to show.
      app.get("/api/flags", authMiddleware, async (req, res) => {
        try {
          const role = req.user?.role || "agent";
          const email = req.user?.email || "";
          const flags = await flagsForUser(role, email);
          res.json({ flags });
        } catch (e) {
          console.error("[flags] read error:", e.message);
          res.json({ flags: {} }); // fail-safe: return no flags rather than 500
        }
      });

      // PUT /api/flags/:name — toggle a flag. Admin only.
      app.put("/api/flags/:name", authMiddleware, async (req, res) => {
        if (req.user?.role !== "admin") {
          return res.status(403).json({ error: "Admin only" });
        }
        try {
          const { enabled } = req.body || {};
          if (typeof enabled !== "boolean") {
            return res.status(400).json({ error: "body.enabled must be boolean" });
          }
          const updated = await setFlag(req.params.name, enabled);
          res.json({ flags: updated });
        } catch (e) {
          console.error("[flags] write error:", e.message);
          res.status(500).json({ error: e.message });
        }
      });

      // GET /api/flags/all — full flag catalogue with metadata. Admin only.
      // Used by settings UI to see descriptions and delete-by dates.
      app.get("/api/flags/all", authMiddleware, async (req, res) => {
        if (req.user?.role !== "admin") {
          return res.status(403).json({ error: "Admin only" });
        }
        try {
          const all = await FeatureFlag.find({}).sort({ name: 1 }).lean();
          res.json({ flags: all });
        } catch (e) {
          res.status(500).json({ error: e.message });
        }
      });
    } catch (e) {
      console.warn("[flags] not enabled:", e.message);
    }

    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => console.log(`Server running on port ${PORT} 🚀`));

  } catch (err) {
    console.log("DB Error ❌", err);
    process.exit(1);
  }
};

start();
