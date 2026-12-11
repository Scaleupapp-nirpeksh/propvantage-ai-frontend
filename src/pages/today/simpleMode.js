// src/pages/today/simpleMode.js
// The new, simpler layout (Today page, three-view switch, short menu) is behind
// a switch while it is being tried out. Open the app once with ?newlook=on to
// turn it on in this browser, and ?newlook=off to go back.
const MODE_KEY = 'pv.simpleMode';
const LAST_VIEW_KEY = 'pv.lastView';

const read = (key) => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const write = (key, value) => {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* private browsing: the choice simply is not remembered */ }
};

// Read the switch from the address bar as soon as the app loads.
(() => {
  if (typeof window === 'undefined') return;
  const flag = new URLSearchParams(window.location.search).get('newlook');
  if (flag === 'on') write(MODE_KEY, '1');
  if (flag === 'off') write(MODE_KEY, null);
})();

export const isSimpleMode = () => read(MODE_KEY) === '1';

// The three ways to see the app. `path` is where each one lives.
export const VIEWS = [
  { id: 'today', label: 'Today', path: '/today' },
  { id: 'ask', label: 'Ask', path: '/ask' },
  { id: 'my', label: 'My dashboard', path: '/workspace?view=my' },
];

// The app opens on whichever view the person used last; Today for new people.
export const getLastView = () => VIEWS.find((v) => v.id === read(LAST_VIEW_KEY)) || VIEWS[0];
export const setLastView = (id) => write(LAST_VIEW_KEY, id);
