/** Reloads the app (a new token and its roles apply from the top). A module of its own so tests can replace it. */
export function reloadApp() {
  window.location.reload();
}
