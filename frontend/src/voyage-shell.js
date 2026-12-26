/**
 * Voyage-Ed V2 App Shell (JavaScript)
 * ────────────────────────────────────────────────────────────
 * Standalone sidebar navigation. Does NOT modify App.js.
 *
 * How it works:
 *   1. Mounts a fixed left sidebar into document.body
 *   2. Nav clicks trigger clicks on existing App.js buttons via
 *      querySelector — the buttons that already exist in the top
 *      bar (Dashboard, Accounts, Reports, etc)
 *   3. Reads current screen state by watching DOM mutations
 *
 * Toggle:
 *   localStorage.setItem('voyage:layout', 'v2') // ON (default now)
 *   localStorage.setItem('voyage:layout', 'v1') // OFF (rollback)
 *
 * Or click the floating pill bottom-right to toggle.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import { Icon } from './v2/VegaUI';

const NAV_SECTIONS = [
  {
    title: 'Overview',
    items: [
      { key: 'dashboard', label: 'Dashboard', icon: '◆', match: /dashboard|home/i },
    ],
  },
  {
    title: 'Sales',
    items: [
      { key: 'leads', label: 'Queries', icon: '◐', match: /lead|enquir|quer/i },
      { key: 'deals', label: 'Bookings', icon: '◈', match: /^bookings?$|deal(?!.*live)/i },
      { key: 'live', label: 'Live Bookings', icon: '✈', match: /live/i },
      { key: 'travelled', label: 'Travelled', icon: '✓', match: /travelled|past trip/i },
      { key: 'clients', label: 'Clients', icon: '◑', match: /client/i },
      { key: 'proposals', label: 'Proposals', icon: '◒', match: /proposal|quote|quotation/i },
    ],
  },
  {
    title: 'Operations',
    items: [
      { key: 'vendors', label: 'Vendors', icon: '◇', match: /vendor|supplier/i },
      { key: 'visa', label: 'Visa Filings', icon: '◊', match: /visa/i },
      { key: 'tasks', label: 'Tasks', icon: '●', match: /task/i },
    ],
  },
  {
    title: 'Finance',
    items: [
      { key: 'accounts', label: 'Accounts', icon: '◆', match: /account|ledger/i },
      { key: 'reports', label: 'Reports', icon: '◕', match: /report|analytic/i },
      { key: 'flyerstudio', label: 'Flyer Studio', icon: '◈', match: /flyer/i },
    ],
  },
  {
    title: 'Admin',
    items: [
      { key: 'users', label: 'Team Members', icon: '◍', match: /team|user/i },
      // GDS Students — the Voyage-Ed on-campus Amadeus training vertical.
      // Admins manage LMS logins + the AI tutor's QRG from here.  The
      // student-facing chat lives on voyage-ed.com/lms, not inside the CRM.
      { key: 'lmsStudents', label: 'GDS Students', icon: '◉', match: /gds|lms|student/i },
    ],
  },
];

/**
 * The sidebar component.
 */
function Sidebar() {
  const [activeKey, setActiveKey] = useState('dashboard');

  const detectActiveScreen = useCallback(() => {
    // When V2 Pages overlay is on, the sidebar's active state is driven by
    // handleNavClick + the 'voyage:nav' events, not by reading V1's DOM
    // (which sits hidden underneath the overlay).
    if (localStorage.getItem('voyage:v2pages') !== 'off') return;

    // Look at document title / URL / visible h1 to guess screen
    const h1 = document.querySelector('h1');
    const h1Text = h1 ? h1.textContent : '';
    const bodyText = document.body.innerText.slice(0, 500);

    for (const section of NAV_SECTIONS) {
      for (const item of section.items) {
        if (item.match.test(h1Text)) {
          setActiveKey(item.key);
          return;
        }
      }
    }
    // Fallback: if a "New Deal" button or deal detail visible → deals
    if (/vendor cost|selling price|deal number/i.test(bodyText)) {
      setActiveKey('deals');
      return;
    }
    if (/accounts|ledger|cash location/i.test(bodyText)) {
      setActiveKey('accounts');
      return;
    }
    if (/reports|export|analytics/i.test(bodyText)) {
      setActiveKey('reports');
      return;
    }
    setActiveKey('dashboard');
  }, []);

  useEffect(() => {
    // Detect on mount + whenever DOM changes materially
    detectActiveScreen();
    const observer = new MutationObserver(() => {
      detectActiveScreen();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: false,
    });
    return () => observer.disconnect();
  }, [detectActiveScreen]);

  useEffect(() => {
    const on = (e) => setActiveKey(e.detail.key);
    window.addEventListener('voyage:route', on);
    return () => window.removeEventListener('voyage:route', on);
  }, []);

  /**
   * Click a nav item — find matching button in the existing App.js
   * top bar and trigger it.
   */
  const handleNavClick = useCallback((key) => {
    setActiveKey(key);

    // When V2 Pages overlay is active, route within it via a custom event
    // instead of hunting for V1 DOM buttons hidden underneath the overlay.
    const v2PagesOn = localStorage.getItem('voyage:v2pages') !== 'off';
    if (v2PagesOn) {
      const v2Routable = {
        dashboard: 'dashboard', leads: 'leads', deals: 'deals',
        live: 'live', travelled: 'travelled',
        clients: 'clients', proposals: 'proposals', vendors: 'vendors',
        visa: 'visa', tasks: 'tasks', accounts: 'accounts', reports: 'reports', flyerstudio: 'flyerstudio', users: 'users', lmsStudents: 'lmsStudents',
      };
      if (v2Routable[key]) {
        // Primary path: direct imperative call, no event/listener race possible.
        if (typeof window.__voyagePagesNav === 'function') {
          window.__voyagePagesNav(v2Routable[key]);
        } else {
          // Fallback in case V2Pages hasn't attached __voyagePagesNav yet.
          window.dispatchEvent(new CustomEvent('voyage:nav', { detail: { key: v2Routable[key] } }));
        }
        return;
      }
      window.veToast && window.veToast('Coming soon', 'info');
      return;
    }

    const clickMap = {
      dashboard: () => {
        // Look for "← Dashboard" or "← Back to Dashboard" button
        const buttons = Array.from(document.querySelectorAll('button'));
        const dashBtn = buttons.find((b) => /dashboard/i.test(b.textContent || ''));
        if (dashBtn) dashBtn.click();
      },
      accounts: () => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const btn = buttons.find((b) => /accounts/i.test(b.textContent || '') && !/back to/i.test(b.textContent || ''));
        if (btn) btn.click();
      },
      reports: () => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const btn = buttons.find((b) => /reports/i.test(b.textContent || ''));
        if (btn) btn.click();
      },
      deals: () => {
        // Dashboard has all deals visible; navigate there
        const buttons = Array.from(document.querySelectorAll('button'));
        const dashBtn = buttons.find((b) => /dashboard/i.test(b.textContent || ''));
        if (dashBtn) dashBtn.click();
        // Scroll to deals section after brief delay
        setTimeout(() => {
          const el = Array.from(document.querySelectorAll('h1,h2,h3,h4')).find((n) =>
            /deals|leads|enquir/i.test(n.textContent || '')
          );
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 200);
      },
      leads: () => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const dashBtn = buttons.find((b) => /dashboard/i.test(b.textContent || ''));
        if (dashBtn) dashBtn.click();
        setTimeout(() => {
          const el = Array.from(document.querySelectorAll('h1,h2,h3,h4')).find((n) =>
            /leads|enquir/i.test(n.textContent || '')
          );
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 200);
      },
      // Others fall back to dashboard for now (features not built)
      clients: () => window.veToast && window.veToast('Clients section — coming in V2 Phase 4', 'info'),
      proposals: () => window.veToast && window.veToast('Proposals — coming in V2 Phase 5', 'info'),
      vendors: () => window.veToast && window.veToast('Vendors master — coming in V2 Phase 3', 'info'),
      visa: () => window.veToast && window.veToast('Visa filings — coming in V2 Phase 5', 'info'),
      tasks: () => window.veToast && window.veToast('Tasks — coming in V2 Phase 4', 'info'),
    };

    const action = clickMap[key];
    if (action) action();
  }, []);

  // Listen for V2's request to hide/show/toggle the sidebar. When a deal
  // opens in V2 we want the deal to take the full screen (especially on
  // Fold5's cover screen — the sidebar was eating ~200px of the tiny
  // viewport). V2 dispatches ve-sidebar-toggle events with mode:
  //   'hide'    → collapse the sidebar entirely (deal is open)
  //   'show'    → restore normal state (deal closed / back to dashboard)
  //   'drawer'  → temporarily overlay it over the deal (hamburger tap)
  //   'close'   → close the drawer (tap outside / after nav click)
  useEffect(() => {
    const handler = (e) => {
      const mode = e.detail && e.detail.mode;
      if (mode === 'hide') document.body.classList.add('ve-sidebar-hidden');
      if (mode === 'show') { document.body.classList.remove('ve-sidebar-hidden'); document.body.classList.remove('ve-sidebar-drawer'); }
      if (mode === 'drawer') document.body.classList.add('ve-sidebar-drawer');
      if (mode === 'close') document.body.classList.remove('ve-sidebar-drawer');
    };
    window.addEventListener('ve-sidebar-toggle', handler);
    return () => window.removeEventListener('ve-sidebar-toggle', handler);
  }, []);

  return (
    <aside id="ve-sidebar" className="v-sidebar" role="navigation" aria-label="Main navigation" onClick={(e) => {
      // If sidebar is in drawer-overlay mode, tapping any nav item should
      // close the drawer. Detect nav clicks by looking for the button
      // ancestor with a data-key attribute.
      if (document.body.classList.contains('ve-sidebar-drawer')) {
        const btn = e.target.closest('button[data-nav-key]');
        if (btn) document.body.classList.remove('ve-sidebar-drawer');
      }
    }}>
      <div className="v-sb-brand">
        <div className="v-sb-brand-mark">V</div>
        <div className="v-sb-brand-text">
          <div className="v-sb-brand-name">Voyage-Ed</div>
          <div className="v-sb-brand-sub">Travels</div>
        </div>
      </div>

      {NAV_SECTIONS.map((section) => (
        <React.Fragment key={section.title}>
          <div className="v-sb-section">{section.title}</div>
          <div className="v-sb-nav">
            {section.items.map((item) => (
              <button
                key={item.key}
                className={`v-sb-item ${activeKey === item.key ? 'active' : ''}`}
                onClick={() => handleNavClick(item.key)}
                type="button"
                data-nav-key={item.key}
              >
                <span className="v-sb-item-icon"><Icon name={item.key} /></span>
                <span className="v-sb-item-label">{item.label}</span>
                {item.badge && <span className="v-sb-item-badge">{item.badge}</span>}
              </button>
            ))}
          </div>
        </React.Fragment>
      ))}

      <button type="button" className="v-sb-old" onClick={() => { localStorage.setItem('voyage:v2pages', localStorage.getItem('voyage:v2pages') === 'off' ? 'on' : 'off'); window.location.reload(); }}>{localStorage.getItem('voyage:v2pages') === 'off' ? 'Back to the new CRM' : 'Open the old CRM'}</button>

      <div className="v-sb-user">
        <div className="v-sb-user-avatar">V</div>
        <div className="v-sb-user-text">
          <div className="v-sb-user-name">Vishal Sharma</div>
          <div className="v-sb-user-role">Founder</div>
        </div>
        <button
          type="button"
          title="Logout"
          onClick={() => {
            if (window.confirm('Log out of Voyage-Ed CRM?')) {
              localStorage.removeItem('token');
              localStorage.removeItem('ve_user');
              window.location.reload();
            }
          }}
          style={{
            marginLeft: 'auto',
            width: 30,
            height: 30,
            background: 'rgba(255,255,255,0.08)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 8,
            color: 'rgba(255,255,255,0.75)',
            cursor: 'pointer',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          ⏻
        </button>
      </div>
    </aside>
  );
}

/**
 * Layout toggle pill — click to switch between V1 (no sidebar) and V2.
 */
function LayoutToggle({ active, onToggle }) {
  return (
    <button
      className="v-layout-toggle"
      onClick={onToggle}
      type="button"
      title={active ? 'Switch to V1 layout (no sidebar)' : 'Switch to V2 layout (with sidebar)'}
    >
      {active ? '◐ V2 Layout ON' : '◑ V2 Layout OFF'}
    </button>
  );
}

/**
 * Mount / unmount the shell based on localStorage flag.
 * Exported for index.js to call.
 */
export function initVoyageShell() {
  const container = document.createElement('div');
  container.id = 'voyage-shell-root';
  document.body.appendChild(container);

  const toggleContainer = document.createElement('div');
  toggleContainer.id = 'voyage-shell-toggle';
  document.body.appendChild(toggleContainer);

  const sidebarRoot = createRoot(container);
  const toggleRoot = createRoot(toggleContainer);

  function render() {
    const flag = localStorage.getItem('voyage:layout');
    const isV2 = flag !== 'v1'; // Default to V2 when no flag set

    if (isV2) {
      document.body.classList.add('v-has-sidebar');
      sidebarRoot.render(<Sidebar />);
    } else {
      document.body.classList.remove('v-has-sidebar');
      sidebarRoot.render(<React.Fragment />);
    }

    toggleRoot.render(
      <LayoutToggle
        active={isV2}
        onToggle={() => {
          localStorage.setItem('voyage:layout', isV2 ? 'v1' : 'v2');
          render();
        }}
      />
    );
  }

  render();

  // Watch for localStorage changes from other tabs
  window.addEventListener('storage', (e) => {
    if (e.key === 'voyage:layout') render();
  });
}
