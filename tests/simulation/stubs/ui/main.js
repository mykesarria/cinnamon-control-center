var notified = []; function notifyError(t, m) { notified.push([t, m]); } function notify(t, m) { notified.push([t, m]); }
var messageTray = { connect() { return 1; }, disconnect() {}, _sources: [] }; var layoutManager = {}; var keybindingManager = {};
