const CSS = `

.email-panel,.email-page { display:flex; flex-direction:column; height:100%; min-height:0; min-width:0; color:var(--text-color); }
.email-panel { container:email-panel / inline-size; overflow-y:auto; }
.email-page { container:email-page / inline-size; background:var(--pane-bg); }
.email-panel .panel-header { gap:6px; }
.email-panel .panel-title { flex:0 0 auto; }
.email-panel-toolbar { display:flex; flex-direction:column; align-items:stretch; flex:none; }
.email-panel .email-panel-toolbar > :is(.email-mailbox-controls,.email-add-account) { flex:none; box-sizing:border-box; height:var(--app-bar-height); border-bottom:1px solid var(--border-light); }
.email-panel .email-panel-toolbar > .email-mailbox-controls { padding:0 6px; }
.email-inline-options { flex:none; border-bottom:1px solid var(--border-light); padding:6px; }
.email-inline-options .email-account-popover { width:auto; max-width:none; max-height:none; padding:0; overflow:visible; }
.email-selector:focus { outline:none; box-shadow:none; }
.email-selector:focus-visible { outline:1px solid var(--accent-color); outline-offset:-1px; }
.email-mailbox-controls .email-icon-btn:focus-visible,.email-header-actions .email-icon-btn:focus-visible { outline:1px solid var(--accent-color); outline-offset:-1px; box-shadow:none; }
.email-mailbox-controls [data-focus-source="pointer"]:focus-visible,.email-header-actions [data-focus-source="pointer"]:focus-visible { outline:none; box-shadow:none; }
.email-header-actions { display:flex; align-items:center; gap:2px; margin-left:auto; flex:none; -webkit-app-region:no-drag; }
.email-selector[aria-expanded="true"] { background:var(--hover-bg); color:var(--title-color); }
.email-add-account { display:flex; align-items:center; gap:6px; width:100%; height:100%; padding:0 12px; border:0; background:none; color:var(--text-secondary); font:inherit; font-size:.8125rem; text-align:left; cursor:pointer; }
.email-add-account:hover { background:var(--hover-bg); color:var(--title-color); }
.email-add-account:focus-visible { outline:2px solid var(--accent-color); outline-offset:-2px; }
.email-add-account svg { width:15px; height:15px; flex:none; }
.email-panel-body { position:relative; display:flex; flex-direction:column; flex:1; min-height:0; padding:0; overflow-y:auto; overscroll-behavior:contain; }
.email-panel-body > .search-field-row { position:sticky; top:0; z-index:2; flex:none; background:var(--container-color); }
.email-panel-body > .email-notice { margin:8px; }
.email-empty { padding:20px 12px; color:var(--text-secondary); font-size:.8125rem; line-height:1.5; }
.email-icon-btn { display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px; flex:0 0 26px; padding:0; border:0; border-radius:5px; background:none; color:var(--text-secondary); cursor:pointer; -webkit-app-region:no-drag; }
.email-icon-btn:hover:not(:disabled),.email-selector:hover:not(:disabled) { background:var(--hover-bg); color:var(--title-color); }
.email-icon-btn:disabled,.email-selector:disabled { opacity:.4; cursor:default; }
.email-icon-btn svg { width:15px; height:15px; }
.email-compose-action { color:var(--accent-color); }
.email-mailbox-controls { display:flex; gap:3px; align-items:center; min-width:0; -webkit-app-region:no-drag; }
.email-mailbox-controls.compact { flex:1; justify-content:flex-start; }
.email-selector { display:flex; align-items:center; gap:5px; min-width:0; max-width:170px; height:26px; padding:0 6px; background:none; border:0; border-radius:5px; color:var(--text-color); font:inherit; font-size:.75rem; cursor:pointer; }
.email-selector span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.email-selector svg { width:14px; height:14px; flex:none; }
.email-selector > svg:last-child { width:10px; }
.email-mailbox-controls.compact .email-selector { flex:0 1 auto; max-width:none; color:var(--title-color); font-size:.8125rem; font-weight:500; }
.email-mailbox-controls.compact .email-selector > svg:last-child { color:var(--text-tertiary); }
.email-mailbox-controls.compact .email-account-selector { flex-shrink:2; color:var(--text-secondary); font-weight:400; }
.email-toolbar { --email-toolbar-action-space:220px; position:relative; display:flex; align-items:center; gap:6px; height:var(--app-bar-height); min-height:var(--app-bar-height); box-sizing:border-box; padding:0 calc(var(--plugin-actions-offset, 0px) + 8px) 0 calc(var(--plugin-navigation-offset, 0px) + 8px); border-bottom:1px solid var(--border-light); background:var(--pane-bg); }
.email-toolbar-title { position:absolute; left:50%; top:calc(var(--app-bar-height) / 2); transform:translate(-50%,-50%); max-width:max(0px,calc(100% - 2 * max(calc(var(--plugin-navigation-offset, 0px) + 8px),calc(var(--plugin-actions-offset, 0px) + var(--email-toolbar-action-space))))); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; text-align:center; color:var(--title-color); font:600 .8125rem/1.4 var(--body-font); }
.email-toolbar > .email-mailbox-controls { flex:1; }
.email-toolbar > .email-message-actions { margin-left:auto; }
.email-message-actions { display:flex; align-items:center; flex:none; }
.email-action-group { display:flex; gap:2px; align-items:center; }
.email-action-group + .email-action-group { margin-left:6px; padding-left:6px; box-shadow:inset 1px 0 var(--border-light); }
.email-icon-btn.email-flagged { color:#e6a817; }
.email-reload[aria-busy="true"] svg { animation:email-reload-spin 1s linear infinite; }
@keyframes email-reload-spin { to { transform:rotate(360deg); } }
@media (prefers-reduced-motion:reduce) { .email-reload[aria-busy="true"] svg { animation:none; } }
.email-list-status { display:flex; justify-content:space-between; flex:none; padding:7px 12px; color:var(--text-secondary); font-size:.6875rem; }
.email-message-list { flex:none; }
.email-message-row { display:flex; align-items:flex-start; gap:10px; min-height:96px; box-sizing:border-box; padding:10px 12px; }
.email-message-row.tagged { min-height:122px; }
.email-message-copy { display:flex; flex-direction:column; min-width:0; flex:1; }
.email-message-top { display:flex; gap:6px; align-items:center; height:18px; }
.email-message-top strong { min-width:0; font-size:.8125rem; line-height:18px; font-weight:600; color:var(--title-color); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.email-message-top time { flex:none; margin-left:auto; white-space:nowrap; font-size:.6875rem; font-variant-numeric:tabular-nums; color:var(--text-secondary); }
.email-unread-dot { flex:none; width:7px; height:7px; border-radius:50%; background:var(--accent-color); }
.email-message-subject { margin-top:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:.75rem; line-height:17px; font-weight:500; color:var(--title-color); }
.email-message-snippet { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; height:32px; margin-top:4px; overflow:hidden; font-size:.71875rem; line-height:16px; color:var(--text-secondary); overflow-wrap:anywhere; }
.email-message-tags { display:flex; flex-wrap:wrap; gap:4px; min-width:0; margin-top:6px; }
.email-tag { display:inline-flex; align-items:center; gap:4px; flex:0 1 auto; min-width:0; max-width:100%; height:20px; box-sizing:border-box; padding:0 7px; border:0; border-radius:6px; background:color-mix(in srgb,var(--text-secondary) 12%,transparent); color:var(--text-secondary); font:500 .6875rem/1 var(--body-font); white-space:nowrap; }
.email-tag > span { min-width:0; overflow:hidden; text-overflow:ellipsis; }
.email-tag.flagged { background:color-mix(in srgb,#e6a817 16%,transparent); color:#e6a817; }
.email-tag svg, .email-tag .email-group-icon { width:11px; height:11px; flex:none; }
.email-group-icon { display:inline-flex; align-items:center; justify-content:center; width:15px; height:15px; flex:none; }
.email-group-icon svg { width:100%; height:100%; display:block; }
.email-message-avatar { position:relative; display:block; width:32px; height:32px; flex:0 0 32px; }
.email-message-avatar > .email-avatar { width:32px; height:32px; }
.email-draft-open { display:block; width:100%; margin:0; padding:0; border:0; border-radius:0; font:inherit; color:inherit; text-align:start; }
.email-draft-open:disabled { cursor:default; }
.email-draft-label { flex:none; align-self:center; padding:1px 5px; border-radius:var(--radius-sm,3px); background:var(--accent-tint-bg); color:var(--accent-tint-text); font-size:.625rem; font-weight:600; line-height:1.4; }
.email-avatar { display:block; width:28px; height:28px; border-radius:50%; object-fit:cover; flex:none; }
.email-avatar-initials { display:grid; place-items:center; box-sizing:border-box; background:#8f969f; color:#fff; font:650 .71875rem/1 var(--body-font); letter-spacing:.02em; text-transform:uppercase; }
.email-swipe-row { position:relative; overflow:hidden; border-bottom:1px solid var(--border-light); background:var(--container-color); }
.email-swipe-content { position:relative; z-index:1; cursor:pointer; touch-action:pan-y; background:var(--container-color); transition:transform 150ms ease-out; }
.email-swipe-content:active { transition:none; }
.email-message-row { transition:background-color 120ms ease-out; }
.email-swipe-content:hover .email-message-row { background:color-mix(in srgb,var(--title-color) 5%,var(--container-color)); }
.email-swipe-row.active .email-message-row { background:color-mix(in srgb,var(--title-color) 11%,var(--container-color)); }
.email-swipe-row.active .email-message-top time { color:var(--title-color); }
.email-swipe-content:focus-visible { outline:2px solid var(--accent-color); outline-offset:-2px; }
.email-swipe-content[data-focus-source="pointer"]:focus-visible { outline:none; }
.email-swipe-tray { position:absolute; top:0; bottom:0; width:0; visibility:hidden; pointer-events:none; overflow:hidden; display:flex; }
.email-swipe-tray.leading { left:0; }
.email-swipe-tray.trailing { right:0; }
.email-swipe-row[data-side="leading"] .email-swipe-tray.leading,.email-swipe-row[data-side="trailing"] .email-swipe-tray.trailing { width:116px; visibility:visible; pointer-events:auto; }
.email-swipe-tray button { flex:0 0 58px; width:58px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; border:0; padding:3px; background:none; color:white; cursor:pointer; font:inherit; font-size:.59375rem; }
.email-swipe-tray button.email-swipe-read { background:var(--accent-color); color:var(--accent-button-text, #fff); }
.email-swipe-tray button.email-swipe-archive { background:#6b7280; }
.email-swipe-tray button.email-swipe-flag { background:#94601c; }
.email-swipe-tray button.danger { background:#ad3645; }
.email-swipe-tray button:disabled { opacity:.45; cursor:default; }
.email-swipe-tray svg { width:16px; height:16px; }
.email-load-more { width:100%; padding:12px; background:none; border:0; color:var(--accent-color); font:inherit; font-size:.75rem; cursor:pointer; }
.email-account-popover,.email-contact-card { width:280px; max-width:calc(100vw - 30px); max-height:420px; overflow:auto; padding:6px; }
.email-popover-label { padding:7px 8px; font-size:.75rem; font-weight:600; color:var(--text-secondary); overflow-wrap:anywhere; }
.email-popover-separator { height:1px; margin:5px 2px; background:var(--border-light); }
.email-account-option { width:100%; display:flex; align-items:center; gap:8px; min-height:32px; padding:6px 8px; border:0; border-radius:5px; background:none; color:var(--text-color); font:inherit; font-size:.8125rem; text-align:left; cursor:pointer; }
.email-account-option:hover { background:var(--hover-bg); }
.email-account-option.selected { background:var(--accent-tint-bg); }
.email-account-option > svg { width:15px; height:15px; flex:none; }
.email-account-check { width:14px; flex:none; color:var(--accent-color); }
.email-account-copy { display:flex; flex-direction:column; min-width:0; flex:1; }
.email-account-copy strong { font-size:.8125rem; color:var(--title-color); font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.email-account-copy small { font-size:.71875rem; color:var(--text-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.email-account-picker { padding:6px; }
.email-account-picker-head { display:flex; align-items:center; justify-content:space-between; min-height:28px; padding:0 8px 5px; border-bottom:1px solid var(--border-light); }
.email-account-picker-title,.email-account-picker-all { padding:2px 4px; border:0; border-radius:5px; background:none; font:inherit; font-size:.75rem; }
.email-account-picker-title { color:var(--accent-color); font-weight:600; }
.email-account-picker-all { color:var(--text-tertiary); cursor:pointer; }
.email-account-picker-all:hover { background:var(--hover-bg); color:var(--title-color); }
.email-account-picker-list { display:flex; flex-direction:column; padding-top:4px; }
.email-account-picker-option { display:flex; align-items:center; gap:8px; width:100%; min-height:32px; padding:6px 8px; border:0; border-radius:5px; background:none; color:var(--text-color); font:inherit; font-size:.8125rem; text-align:left; cursor:pointer; }
.email-account-picker-option:hover,.email-account-picker-option.active { background:var(--hover-bg); color:var(--title-color); }
.email-account-picker-option.active { border-radius:0; }
.email-account-picker-option.active.selection-run-start { border-top-left-radius:5px; border-top-right-radius:5px; }
.email-account-picker-option.active.selection-run-end { border-bottom-right-radius:5px; border-bottom-left-radius:5px; }
.email-account-picker-option.active:hover { background:color-mix(in srgb,var(--title-color) 14%,transparent); }
.email-account-picker-option.active:has(+ .email-account-picker-option:hover),.email-account-picker-option:hover:has(+ .email-account-picker-option.active) { border-bottom-right-radius:0; border-bottom-left-radius:0; }
.email-account-picker-option.active + .email-account-picker-option:hover,.email-account-picker-option:hover + .email-account-picker-option.active { border-top-left-radius:0; border-top-right-radius:0; }
.email-row-label { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
/* The host draws an HTML body as its own layer above this frame. A classic scrollbar keeps its own gutter, which that layer never covers,
   so the reader shows one scrollbar beside the header and the message alike instead of an overlay scrollbar hidden under the body.
   The gutter is reserved before the body loads, so the message never shifts left when the scrollbar appears. */
.email-reader { flex:1; min-height:0; overflow:auto; scrollbar-gutter:stable; scrollbar-width:auto; scrollbar-color:auto; }
.email-reader::-webkit-scrollbar { width:calc(var(--scrollbar-size, 3px) + 6px); }
.email-reader::-webkit-scrollbar-track { background:transparent; }
.email-reader::-webkit-scrollbar-thumb { border:3px solid transparent; border-radius:999px; background:var(--scrollbar-color) padding-box; }
.email-reader::-webkit-scrollbar-thumb:hover { background:var(--scrollbar-hover-color) padding-box; }
.email-reader-inner { display:flex; flex-direction:column; min-height:100%; max-width:none; }
.email-reader-header { display:grid; grid-template-columns:40px minmax(0,1fr); gap:16px; align-items:start; padding:16px 20px; border-bottom:1px solid var(--border-light); flex:none; }
.email-reader-avatar { display:block; width:40px; height:40px; }
.email-reader-avatar > .email-avatar { width:40px; height:40px; }
.email-reader-avatar > .email-avatar-initials { background:#8f969f; color:#fff; font-size:1rem; font-weight:650; text-transform:uppercase; }
.email-reader-summary { min-width:0; }
.email-reader-subject { margin:2px 0 0; color:var(--text-color); font:400 .8125rem/1.5 var(--body-font); overflow-wrap:anywhere; }
.email-reader-identity { display:flex; align-items:baseline; gap:12px; min-width:0; }
.email-reader-sender { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--title-color); font:600 .9375rem/1.4 var(--body-font); }
.email-reader-identity > .email-reader-date { flex:none; margin-left:auto; }
.email-reader-addresses { display:grid; grid-template-columns:max-content minmax(0,1fr); gap:2px 6px; margin:2px 0 0; font-size:.8125rem; line-height:1.5; }
.email-reader-addresses .email-property-people { flex-direction:row; flex-wrap:wrap; gap:2px 10px; }
.email-reader-addresses .email-property-person { flex-direction:row; flex-wrap:wrap; align-items:baseline; gap:0 6px; }
.email-reader-meta { display:contents; }
.email-reader-meta dt { color:var(--title-color); font-weight:600; }
.email-reader-meta dd { min-width:0; margin:0; color:var(--text-color); overflow-wrap:anywhere; }
.email-reader-context { grid-column:1 / -1; display:flex; align-items:center; justify-content:flex-end; min-width:0; border-top:1px solid var(--border-light); padding-top:12px; color:var(--text-secondary); font-size:.75rem; }
.email-reader-date { display:block; margin:0; white-space:nowrap; color:var(--text-secondary); font-size:.75rem; font-variant-numeric:tabular-nums; }
.email-reader-body { flex:0 0 auto; min-width:0; width:100%; box-sizing:border-box; max-width:820px; margin:20px auto 0; padding:0 20px 20px; font:400 .9375rem/1.7 var(--body-font); color:var(--text-color); white-space:pre-wrap; overflow-wrap:anywhere; }
.email-attachments { display:flex; flex-wrap:wrap; align-items:center; gap:6px; box-sizing:border-box; width:100%; max-width:820px; margin:16px auto 0; padding:0 20px; font-size:.75rem; color:var(--text-secondary); white-space:normal; }
.email-preview .email-attachments { margin:12px 0 0; padding:0; }
.email-attachment { display:inline-flex; align-items:center; gap:6px; max-width:100%; min-width:0; height:28px; padding:0 10px; border:1px solid var(--border-light); border-radius:5px; background:none; color:var(--text-color); font:inherit; cursor:pointer; }
.email-attachment:hover:not(:disabled) { background:var(--hover-bg); }
.email-attachment:disabled { cursor:default; color:var(--text-tertiary); }
.email-attachment svg { flex:0 0 auto; width:14px; height:14px; }
.email-attachment-name { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.email-attachment small { flex:0 0 auto; color:var(--text-secondary); }
.email-attachment-status { flex-basis:100%; overflow-wrap:anywhere; }
.email-body-options { display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin-bottom:12px; white-space:normal; font-size:.71875rem; color:var(--text-secondary); }
.email-message-loading { display:flex; align-items:center; justify-content:center; min-height:180px; height:100%; }
.email-person { display:inline-flex; flex-wrap:wrap; gap:3px 6px; align-items:baseline; font:inherit; color:inherit; max-width:100%; overflow-wrap:anywhere; }
button.email-person { border:0; padding:0; background:none; text-align:left; cursor:pointer; }
.email-person.linked > span { color:var(--accent-color); }
.email-person.linked:hover > span { text-decoration:underline; }
.email-person small { color:var(--text-secondary); font-size:.75rem; }
.email-placeholder { display:grid; place-items:center; flex:1; min-height:0; padding:24px; color:var(--text-secondary); text-align:center; }
.email-placeholder-content { display:flex; flex-direction:column; align-items:center; max-width:280px; }
.email-placeholder-icon { display:grid; place-items:center; margin-bottom:12px; color:var(--title-color); opacity:.55; }
.email-placeholder-icon svg { width:32px; height:32px; }
.email-placeholder-title { margin:0; color:var(--text-secondary); font:400 .8125rem/1.45 var(--body-font); }
.email-placeholder-action { min-height:30px; margin-top:8px; padding:5px 10px; }
.email-btn { display:inline-flex; align-items:center; justify-content:center; gap:6px; padding:6px 12px; font:inherit; font-size:.75rem; font-weight:550; cursor:pointer; border-radius:6px; border:1px solid var(--border-light); background:var(--container-color-light); color:var(--text-color); }
.email-btn svg { width:15px; height:15px; }
.email-btn:hover:not(:disabled) { background:var(--hover-bg); }
.email-btn.primary { background:var(--accent-color); color:var(--accent-button-text, #fff); border-color:var(--accent-color); }
.email-btn:disabled { opacity:.4; cursor:default; }
.email-form { flex:1; min-height:0; overflow:auto; padding:16px 20px; display:flex; flex-direction:column; gap:0; }
.email-compose-header { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:12px; }
.email-form h2 { margin:0; color:var(--title-color); font-size:1rem; }
.email-reveal-recipients { align-self:flex-end; padding:6px 0; border:0; background:none; color:var(--text-secondary); font:inherit; font-size:.75rem; cursor:pointer; }
.email-reveal-recipients:hover { color:var(--text-color); }
.email-recipient-field,.email-compose-subject { display:flex; align-items:baseline; gap:12px; padding:10px 0; border-bottom:1px solid var(--border-light); }
.email-field-label { width:60px; flex:0 0 60px; color:var(--text-secondary); font-size:.8125rem; }
.email-recipient-chips { display:flex; flex-wrap:wrap; gap:5px; flex:1; min-width:0; align-items:center; }
.email-recipient-chip { display:inline-flex; align-items:center; gap:6px; max-width:100%; border-radius:5px; padding:3px 6px; background:var(--container-color-light); font-size:.8125rem; }
.email-recipient-chip > button { border:0; background:none; color:var(--text-secondary); cursor:pointer; }
.email-recipient-add { flex:1 1 120px; min-width:0; max-width:100%; border:0; background:none; padding:4px 0; font:inherit; font-size:.8125rem; color:var(--text-secondary); text-align:left; cursor:text; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.email-recipient-popover { padding:10px; width:340px; max-width:calc(100vw - 32px); }
.email-recipient-results { max-height:250px; overflow:auto; margin:6px 0; }
.email-recipient-error { color:var(--negative-color); padding:8px 0; font-size:.75rem; }
.email-compose-subject input { flex:1; min-width:0; font:inherit; font-size:.875rem; border:0; outline:0; background:none; color:var(--text-color); }
.email-compose-body { flex:1; min-height:220px; resize:none; padding:20px 0; border:0; outline:0; background:none; color:var(--text-color); font:400 .9375rem/1.65 var(--body-font); }
.email-form-actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:8px; }
.email-preview { padding:14px 15px; overflow:auto; height:100%; font-size:.8125rem; }
.email-preview-subject { margin:0 0 10px; color:var(--title-color); font-size:1rem; }
.email-preview-meta { color:var(--text-secondary); margin-bottom:5px; font-size:.75rem; overflow-wrap:anywhere; }
.email-preview-body { margin-top:16px; padding-top:16px; border-top:1px solid var(--border-light); white-space:pre-wrap; overflow-wrap:anywhere; line-height:1.65; }
@container email-page (max-width:700px) {
 .email-toolbar { --email-toolbar-action-space:8px; height:calc(2 * var(--app-bar-height)); min-height:calc(2 * var(--app-bar-height)); }
 .email-toolbar > .email-message-actions { position:absolute; right:8px; bottom:calc((var(--app-bar-height) - 26px) / 2); margin-left:0; }
 .email-reader-header { gap:12px; padding:16px; }
 .email-reader-body { margin-top:24px; padding:0 22px; }
 .email-reader.html .email-body-options { padding-left:22px; padding-right:22px; }
}
@container email-page (max-width:480px) {
 .email-account-selector span { display:none; }
 .email-toolbar .email-sync { display:none; }
 .email-reader-header { grid-template-columns:32px minmax(0,1fr); gap:10px; padding:14px; }
 .email-reader-avatar,.email-reader-avatar > .email-avatar { width:32px; height:32px; }
 .email-reader-avatar > .email-avatar-initials { font-size:.875rem; }
 .email-reader-addresses { grid-column:1 / -1; }
 .email-reader-body { margin-top:18px; padding:0 18px; }
 .email-reader.html .email-body-options { padding-left:18px; padding-right:18px; }
 .email-form { padding:18px; }
 .email-compose-header { align-items:flex-start; flex-direction:column; gap:10px; }
 .email-form-actions { justify-content:flex-start; }
 .email-selector { max-width:110px; }
}
@container email-page (max-width:320px) {
 .email-toolbar { gap:3px; }
 .email-toolbar .email-selector { flex:0 0 26px; padding:0 5px; }
 .email-toolbar .email-selector span,.email-toolbar .email-selector > svg:last-child,.email-toolbar .email-reveal-sidebar { display:none; }
 .email-reader-header { grid-template-columns:36px minmax(0,1fr); gap:8px; }
 .email-reader-avatar,.email-reader-avatar > .email-avatar { width:36px; height:36px; }
}
.email-notice { display:flex; gap:8px; padding:8px 9px; border-radius:var(--radius-sm);
  border:1px solid color-mix(in srgb, var(--negative-color) 32%, transparent);
  background:color-mix(in srgb, var(--negative-color) 9%, transparent); }
.email-notice-glyph { flex:0 0 auto; margin-top:1px; color:var(--negative-color); }
.email-notice-glyph svg { display:block; width:14px; height:14px; }
.email-notice-body { display:flex; flex-direction:column; gap:2px; min-width:0; }
.email-notice-title { font-size:0.75rem; font-weight:600; color:var(--text-color); }
.email-notice-detail { font-size:0.71875rem; line-height:1.45; color:var(--text-secondary); overflow-wrap:anywhere; white-space:pre-line; }
.email-notice-actions { display:flex; gap:12px; margin-top:5px; }
.email-notice-btn { padding:0; border:none; background:none; cursor:pointer; font:inherit;
  font-size:0.71875rem; font-weight:600; color:var(--accent-color); }
.email-notice-btn:hover { text-decoration:underline; }
.email-notice-btn.subtle { color:var(--text-tertiary); font-weight:500; }
.email-notice-btn.subtle:hover { color:var(--text-secondary); }
.email-notice-slot { padding:10px 16px 0; }

.email-reader.html .email-reader-body { max-width:none; margin:0; padding:0; }
.email-reader.html .email-body-options { margin:24px 0 12px; padding:0 64px; }

.email-settings-empty { margin:0; padding:10px 2px; font-size:0.8125rem; color:var(--text-secondary); line-height:1.5; }
.email-glyph-mail { width:18px; height:18px; }
.email-badge { display:inline-flex; align-items:center; gap:6px; flex:none; font-size:0.6875rem; padding:2px 9px;
  border-radius:999px; border:1px solid var(--border-medium, rgba(128,128,128,.3)); color:var(--text-secondary);
  white-space:nowrap; }
.email-dot { width:6px; height:6px; flex:0 0 auto; border-radius:50%; }
.email-dot.ok { background:#2fab53; }
.email-dot.off { background:#e5484d; }
.email-badge.ok { background:var(--accent-tint-bg); color:var(--accent-tint-text); border-color:transparent; }
.email-badge.off { background:var(--container-color-alt, rgba(128,128,128,.08)); }
.email-reauth { display:flex; align-items:center; flex:none; font-size:0.75rem; color:#ff453a; }
.email-detail-identity { display:flex; align-items:center; gap:12px; padding-bottom:12px;
  border-bottom:1px solid var(--border-light, rgba(128,128,128,.18)); }

.email-preview-title-row { display:flex; align-items:flex-start; gap:8px; }
.email-preview-title-row h3 { flex:1; }
.email-preview-title-row > svg { color:#e39b21; width:15px; height:15px; }
.email-preview-overview { text-align:center; }
.email-preview-overview h3 { margin:8px 0 2px; font-size:.9375rem; }
.email-preview-overview > p { margin:0; color:var(--text-tertiary); font-size:.6875rem; overflow-wrap:anywhere; }
.email-preview-glyph { display:grid; place-items:center; width:38px; height:38px; margin:5px auto 0; border-radius:10px;
  background:var(--accent-tint-bg); color:var(--accent-color); }
.email-overview-stats { display:grid; grid-template-columns:repeat(3,1fr); gap:5px; margin-top:16px; }
.email-overview-stats > div { display:flex; flex-direction:column; gap:2px; padding:8px 4px; border-radius:7px; background:var(--container-color-light); }
.email-overview-stats strong { font-size:.875rem; }
.email-overview-stats span { color:var(--text-tertiary); font-size:.59375rem; }
.email-property-lines { white-space:pre-line; overflow-wrap:anywhere; }
.email-properties .email-property-toggle { align-items:center; }
.email-properties .email-property-toggle .props-info-value { display:flex; justify-content:flex-end; }
.email-property-people { display:flex; flex-direction:column; gap:8px; }
.email-property-person { display:flex; flex-direction:column; gap:2px; min-width:0; line-height:1.4; }
.email-property-name { font-weight:500; color:var(--title-color); }
.email-property-person small { font-size:var(--smaller-font-size); overflow-wrap:anywhere; }
.email-meta { padding:10px 12px 18px; }
.email-meta-section + .email-meta-section { margin-top:16px; }
.email-meta-section h4 { margin:0 0 7px; color:var(--text-tertiary); font-size:.65625rem; text-transform:uppercase; letter-spacing:.045em; }
.email-meta-fact { display:grid; grid-template-columns:minmax(70px, .8fr) minmax(0, 1.2fr); gap:10px; padding:4px 0; font-size:.71875rem; line-height:1.35; }
.email-meta-fact > span { color:var(--text-tertiary); }
.email-meta-fact > strong { min-width:0; color:var(--text-secondary); font-weight:500; overflow-wrap:anywhere; }
.email-meta-placeholder { min-height:140px; height:auto; }


.email-filter-controls{display:grid;gap:8px;padding:8px 10px}
.email-filter-row{display:grid;grid-template-columns:minmax(64px,1fr) minmax(0,2fr);align-items:center;gap:12px;font-size:0.75rem}
.email-filter-row>:last-child{min-width:0;width:100%}
.email-filter-controls.in-settings{padding:0;gap:0}
.email-filter-controls .settings-select,.email-message-organization .settings-select{min-width:0;max-width:60%;border:1px solid var(--border-light);border-radius:5px;background:var(--pane-bg);color:var(--text-color);padding:4px 6px;font:inherit}
.email-filter-reset{justify-self:end;font-size:0.6875rem;color:var(--text-secondary)}
.email-message-organization{display:flex;align-items:center;gap:6px;margin-top:10px;flex-wrap:wrap;font-size:0.6875rem}
.email-org-icon{width:13px;height:13px}
.email-org-chip{display:inline-flex;align-items:center;gap:5px;max-width:100%;height:24px;box-sizing:border-box;padding:0 4px 0 8px;border:0;border-radius:6px;background:color-mix(in srgb,var(--email-tag-color,var(--accent-color)) 18%,transparent);color:var(--email-tag-color,var(--accent-color));font-weight:500}
.email-org-chip .email-group-icon{color:inherit}
.email-org-chip-basis{flex:none;padding-left:5px;border-left:1px solid color-mix(in srgb,currentColor 30%,transparent);opacity:.8;font-variant-numeric:tabular-nums}
.email-message-organization .email-org-chip-main{gap:5px;min-width:0;height:24px;padding:0;color:inherit;font:inherit}
.email-message-organization .email-org-chip-main:hover{background:none;color:inherit;text-decoration:underline;text-underline-offset:2px}
.email-org-chip-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.email-message-organization .email-org-chip-remove{width:16px;height:16px;padding:0;justify-content:center;border-radius:4px;color:inherit;opacity:.65}
.email-message-organization .email-org-chip-remove:hover{opacity:1;background:color-mix(in srgb,var(--email-tag-color,var(--accent-color)) 22%,transparent);color:inherit}
.email-message-organization .email-org-chip-remove svg{width:11px;height:11px}
.email-message-organization :is(.email-org-add,.email-org-sort){gap:4px;height:24px;padding:0 6px;border:0;border-radius:6px;background:none;color:var(--text-secondary)}
.email-message-organization :is(.email-org-add,.email-org-sort):hover:not(:disabled){background:var(--hover-bg);color:var(--title-color)}
.email-message-organization :is(.email-org-add,.email-org-sort) svg{width:12px;height:12px}
.email-message-organization .email-org-sort{margin-left:auto}
.email-message-organization .email-org-sort:disabled{cursor:default}
.email-org-sort[aria-busy="true"] svg{animation:email-reload-spin 1s linear infinite}
@media (prefers-reduced-motion:reduce){.email-org-sort[aria-busy="true"] svg{animation:none}}
.email-group-picker-popover{box-sizing:border-box;width:100%;min-width:260px;padding:6px}
.email-group-picker-list{max-height:400px;overflow-y:auto}
.email-group-picker-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 8px 2px}
.email-group-picker-hint{font-size:.6875rem;color:var(--text-tertiary)}
.email-group-picker-clear{border:0;background:none;padding:2px 4px;border-radius:4px;color:var(--text-secondary);font:inherit;font-size:.6875rem;cursor:pointer}
.email-group-picker-clear:hover{background:var(--hover-bg);color:var(--negative-color,#dc2626)}
/* The category select is a host widget: its placeholder needs a definite width or the widget collapses to nothing. */
.email-category-picker{flex:0 1 200px;min-width:140px}
.email-category-picker .settings-select{width:100%;max-width:none}
.email-message-organization button{display:inline-flex;align-items:center;height:22px;background:transparent;border:0;border-radius:6px;color:var(--text-secondary);padding:0 6px;font:inherit;cursor:pointer}
.email-message-organization button:hover{background:var(--hover-bg);color:var(--title-color)}
.email-message-organization:empty{display:none}
.email-settings-hint{margin:0;font-size:0.75rem;color:var(--text-secondary);line-height:1.5}
.email-vcf-status,.email-vcf-context-note,.email-sort-notice{margin-top:4px;color:var(--text-tertiary)}
.email-icon-folder-note{margin-top:6px;color:var(--text-tertiary);font-size:.6875rem}
.email-error{color:var(--tint-red-text, var(--negative-color, #dc2626));font-size:.75rem;margin:4px 0 0}
.email-organization-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px;margin-top:10px}
.settings-section:has(.email-group-editor),.settings-section:has(.email-smart-groups),.settings-section:has(.email-sort-existing-header){min-width:0;max-width:100%;width:100%;box-sizing:border-box}
.email-smart-groups{display:flex;flex-direction:column;gap:2px;min-width:0;max-width:100%;width:100%;box-sizing:border-box}
.email-group-editor{display:flex;flex-direction:column;gap:8px;min-width:0;max-width:100%;margin-top:8px}
.email-group-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.email-group-bar .email-tree-search{flex:1 1 150px;margin:0}
.email-tree-search{display:flex;align-items:center;gap:6px;min-width:0;height:28px;box-sizing:border-box;margin:2px 0 4px;padding:0 8px;border:1px solid var(--control-border, var(--border-light));border-radius:var(--control-radius, 5px);background:var(--control-bg, var(--pane-bg));color:var(--text-tertiary)}
.email-tree-search:focus-within{border-color:var(--control-focus-border, var(--accent-color))}
.email-tree-search svg{width:13px;height:13px;flex:none}
.email-tree-search input{flex:1;min-width:0;padding:0;border:0;outline:0;background:none;color:var(--text-color);font:inherit;font-size:.75rem}
.email-tree-none{padding:8px}
.email-group-tile{display:grid;place-items:center;width:24px;height:24px;flex:none;border-radius:6px;background:color-mix(in srgb,var(--email-group-color,var(--title-color)) 15%,transparent);color:var(--email-group-color,var(--text-secondary))}
.email-group-tile .email-group-icon{width:14px;height:14px}
.email-group-list{list-style:none;margin:0;padding:0;min-width:0;overflow:hidden;border:1px solid var(--border-light);border-radius:var(--radius, 6px);background:var(--container-color)}
.email-group-item{position:relative;min-width:0}
.email-group-item + .email-group-item[data-depth="0"]{border-top:1px solid var(--border-light)}
.email-group-row{position:relative;display:flex;align-items:center;gap:2px;min-height:40px;min-width:0;box-sizing:border-box;padding:0 6px 0 calc(24px + var(--email-depth, 0) * 22px)}
.email-group-item:not([data-depth="0"]) > .email-group-row{min-height:36px}
.email-group-item:not([data-depth="0"])::after{content:'';position:absolute;top:0;bottom:0;left:calc(34px + (var(--email-depth, 1) - 1) * 22px);width:1px;background:var(--border-light);pointer-events:none}
.email-group-item[data-depth="2"]{background-image:linear-gradient(var(--border-light),var(--border-light));background-size:1px 100%;background-position:34px 0;background-repeat:no-repeat}
.email-group-row:hover{background-color:var(--hover-bg)}
.email-group-item.open{background-color:color-mix(in srgb,var(--email-group-color,var(--accent-color)) 5%,transparent)}
.email-group-row[data-reorder-active="true"]{opacity:.5}
.email-group-row[data-drop-position]::before{content:'';position:absolute;left:calc(30px + var(--email-depth, 0) * 22px);right:6px;height:var(--drop-knob);margin-top:var(--drop-indicator-inset);margin-bottom:var(--drop-indicator-inset);background:var(--drop-indicator-fill);pointer-events:none;z-index:1}
.email-group-row[data-drop-position="before"]::before{top:-1px}
.email-group-row[data-drop-position="after"]::before{bottom:-1px}
.email-group-row.nest{box-shadow:inset 0 0 0 2px var(--accent-color);border-radius:var(--radius, 6px)}
.email-group-grip{position:absolute;top:50%;left:3px;width:18px;transform:translateY(-50%);opacity:0;transition:opacity .12s ease}
.email-group-grip svg{width:14px;height:14px}
.email-group-row:hover .email-group-grip,.email-group-grip:focus-visible{opacity:1}
.email-tree-fold{display:grid;place-items:center;width:20px;height:24px;flex:none;padding:0;border:0;border-radius:4px;background:none;color:var(--text-tertiary)}
button.email-tree-fold{cursor:pointer}
button.email-tree-fold:hover:not(:disabled){background:var(--hover-bg);color:var(--title-color)}
.email-tree-fold svg{width:12px;height:12px}
.email-group-main{display:flex;align-items:center;gap:10px;flex:1 1 0;min-width:0;min-height:34px;padding:3px 4px;border:0;border-radius:5px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.email-group-main:focus-visible,.email-tree-pick:focus-visible,.email-tree-fold:focus-visible,.email-group-action:focus-visible,.email-label-chip:focus-visible,.email-preset-add:focus-visible,.email-preset-child:focus-visible{outline:2px solid var(--accent-color);outline-offset:-2px}
.email-group-copy{display:flex;flex-direction:column;min-width:0;flex:1}
.email-group-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.8125rem;line-height:1.35;font-weight:550;color:var(--title-color)}
.email-group-item:not([data-depth="0"]) .email-group-title{font-weight:450}
.email-group-summary{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.6875rem;line-height:1.35;color:var(--text-tertiary)}
.email-group-note{flex:none;padding:0 4px;font-size:.6875rem;color:var(--text-tertiary);white-space:nowrap}
.email-group-count{flex:none;min-width:18px;padding:1px 6px;box-sizing:border-box;border-radius:999px;background:color-mix(in srgb,var(--email-group-color,var(--accent-color)) 15%,transparent);color:var(--email-group-color,var(--title-color));font-size:.6875rem;font-weight:600;font-variant-numeric:tabular-nums;text-align:center}
.email-group-actions{display:flex;align-items:center;flex:none}
.email-group-action{display:grid;place-items:center;width:24px;height:24px;padding:0;border:0;border-radius:5px;background:none;color:var(--text-tertiary);cursor:pointer}
.email-group-actions .email-group-action{opacity:.7;transition:opacity .12s ease}
.email-group-actions .email-group-action:first-child:not(:last-child){opacity:0}
.email-group-actions .email-group-action:is(:first-child,:last-child):focus-visible,.email-group-row:hover .email-group-actions .email-group-action,.email-group-item.open > .email-group-row .email-group-actions .email-group-action{opacity:1}
.email-group-row:hover .email-group-action,.email-group-item.open > .email-group-row .email-group-action,.email-group-action:focus-visible{opacity:1}
.email-group-action:hover{background:var(--hover-bg);color:var(--title-color)}
.email-group-action svg{width:14px;height:14px}
.email-group-inside-field .select-field{width:100%;max-width:none}
.email-group-details{display:flex;flex-direction:column;gap:12px;min-width:0;box-sizing:border-box;padding:4px 14px 14px calc(48px + var(--email-depth, 0) * 22px)}
.email-group-identity{display:flex;align-items:center;gap:8px;min-width:0}
.email-group-identity .email-group-name-input{flex:1;min-width:0}
.email-icon-picker-btn{display:grid;place-items:center;width:30px;height:30px;flex:none;padding:0;border:1px solid transparent;border-radius:var(--radius, 6px);background:color-mix(in srgb,var(--email-group-color,var(--title-color)) 15%,transparent);color:var(--email-group-color,var(--text-secondary));cursor:pointer}
.email-icon-picker-btn:hover{background:color-mix(in srgb,var(--email-group-color,var(--title-color)) 25%,transparent)}
.email-icon-picker-btn:focus-visible{outline:2px solid var(--accent-color);outline-offset:1px}
.email-group-color-slot{display:inline-flex;align-items:center;flex:none}
.email-group-field{display:flex;flex-direction:column;gap:4px;min-width:0;max-width:100%}
.email-group-field-label{font-size:.6875rem;font-weight:600;color:var(--text-secondary)}
.email-group-field-hint{font-size:.6875rem;color:var(--text-tertiary)}
.email-group-field-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;align-items:start;min-width:0}
.email-group-field > [data-plugin-widget]{width:100%;min-width:0;max-width:100%;box-sizing:border-box}
.email-group-toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:.75rem;color:var(--text-color)}
.email-group-foot{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.email-group-foot-space{flex:1}
.email-group-totals{color:var(--text-tertiary);font-size:.6875rem}
.email-presets{display:flex;flex-direction:column;gap:8px;min-width:0;padding:10px;border:1px solid var(--border-light);border-radius:var(--radius, 6px);background:var(--container-color)}
.email-presets-head{display:flex;align-items:center;gap:6px;font-size:.8125rem;color:var(--title-color)}
.email-presets-head strong{flex:1;color:var(--title-color);font-weight:600}
.email-presets-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;min-width:0}
.email-preset{display:flex;flex-direction:column;gap:6px;min-width:0;padding:8px;border-radius:var(--radius, 6px);background:color-mix(in srgb,var(--email-group-color) 6%,transparent)}
.email-preset header{display:flex;align-items:center;gap:8px;min-width:0;min-height:24px}
.email-preset header strong{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.75rem;font-weight:600;color:var(--title-color)}
.email-preset-add{display:inline-flex;align-items:center;justify-content:center;gap:3px;min-width:24px;height:24px;flex:none;padding:0 5px;border:0;border-radius:6px;background:color-mix(in srgb,var(--email-group-color) 18%,transparent);color:var(--email-group-color);font:600 .6875rem/1 var(--body-font);cursor:pointer}
.email-preset-add:hover{background:color-mix(in srgb,var(--email-group-color) 30%,transparent)}
.email-preset-add svg,.email-preset-done svg{width:12px;height:12px}
.email-preset-done{display:inline-flex;align-items:center;gap:3px;flex:none;font-size:.6875rem;color:var(--text-tertiary)}
.email-preset-children{display:flex;flex-wrap:wrap;gap:4px;min-width:0}
.email-preset-child{display:inline-flex;align-items:center;gap:4px;max-width:100%;height:22px;padding:0 6px;border:0;border-radius:6px;background:var(--pane-bg);color:var(--text-color);font:inherit;font-size:.6875rem;cursor:pointer}
.email-preset-child:hover:not(:disabled){background:color-mix(in srgb,var(--email-group-color) 18%,transparent)}
.email-preset-child:disabled{color:var(--text-tertiary);cursor:default}
.email-preset-child .email-group-icon{width:12px;height:12px;color:var(--email-group-color)}
.email-preset-child > span:not(.email-group-icon){min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.email-preset-child > svg{width:10px;height:10px;flex:none;color:var(--text-tertiary)}
.email-tree{display:flex;flex-direction:column;min-width:0}
.email-tree-row{position:relative;display:flex;align-items:center;min-width:0;padding-inline-start:calc(var(--email-depth, 0) * 18px)}
.email-tree-pick{display:flex;align-items:center;gap:8px;flex:1;min-width:0;min-height:30px;padding:2px 8px 2px 4px;border:0;border-radius:5px;background:none;color:var(--text-color);font:inherit;font-size:.8125rem;text-align:left;cursor:pointer}
.email-tree-pick .email-group-tile{width:22px;height:22px}
.email-tree-pick .email-group-tile .email-group-icon{width:13px;height:13px}
.email-tree-pick:hover:not(:disabled){background:var(--hover-bg)}
.email-tree-pick:disabled{opacity:.45;cursor:default}
.email-tree-row.selected > .email-tree-pick{background:color-mix(in srgb,var(--email-group-color) 14%,transparent);color:var(--title-color);font-weight:500}
.email-tree-row.empty .email-row-label{color:var(--text-secondary)}
.email-tree-pick small{flex:none;color:var(--text-tertiary);font-size:.6875rem;font-variant-numeric:tabular-nums}
.email-tree-row.empty small{visibility:hidden}
.email-label-set{display:grid;grid-template-columns:52px minmax(0,1fr);gap:6px;align-items:start;padding:2px 8px}
.email-label-set-name{padding-top:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.6875rem;color:var(--text-tertiary)}
.email-label-set-chips{display:flex;flex-wrap:wrap;gap:4px;min-width:0}
.email-tree-more{align-self:flex-start;margin:2px 0 4px 20px;padding:4px 6px;border:0;border-radius:5px;background:none;color:var(--text-tertiary);font:inherit;font-size:.75rem;cursor:pointer}
.email-tree-more:hover{background:var(--hover-bg);color:var(--title-color)}
.email-tree-check{width:14px;flex:none;color:var(--email-group-color)}
.email-tree-check svg{width:14px;height:14px;display:block}
.email-label-bar{display:flex;align-items:center;gap:4px;flex:none;padding:8px 10px 2px;overflow-x:auto;scrollbar-width:none}
.email-label-bar::-webkit-scrollbar{display:none}
.email-label-chip{display:inline-flex;align-items:center;gap:5px;flex:none;height:24px;padding:0 9px;border:0;border-radius:999px;background:color-mix(in srgb,var(--email-group-color) 12%,transparent);color:var(--text-color);font:500 .6875rem/1 var(--body-font);white-space:nowrap;cursor:pointer}
.email-label-chip .email-group-icon{width:12px;height:12px;color:var(--email-group-color)}
.email-label-chip small{color:var(--text-tertiary);font-size:.6875rem;font-variant-numeric:tabular-nums}
.email-label-chip:hover{background:color-mix(in srgb,var(--email-group-color) 22%,transparent)}
.email-label-chip:is([aria-pressed="true"],[aria-checked="true"]){background:color-mix(in srgb,var(--email-group-color) 34%,transparent);color:var(--title-color)}
.email-label-chip[aria-pressed="true"] small{color:inherit}
.email-label-clear{width:24px;height:24px;flex-basis:24px}
.email-tag.pill,.email-org-chip.label{border-radius:999px}
.email-commit-input,.email-commit-textarea{width:100%;box-sizing:border-box;min-height:var(--control-min-height, 30px);padding:var(--control-padding, 6px 10px);border-radius:var(--control-radius, var(--radius-sm, 5px));border:1px solid var(--control-border, var(--border-medium));background:var(--control-bg, var(--pane-bg));color:var(--control-text, var(--text-color));font:inherit;font-size:.8125rem;outline:none}
.email-commit-textarea{resize:vertical;line-height:1.45;min-height:54px}
.email-commit-input:focus,.email-commit-textarea:focus{border-color:var(--control-focus-border, var(--accent-color));box-shadow:0 0 0 2px var(--control-focus-ring, transparent)}
.email-icon-picker-body{display:grid;gap:8px;width:264px;padding:2px}
.email-icon-picker-search{width:100%;box-sizing:border-box}
.email-icon-picker-default{padding:6px 8px;border:1px dashed var(--border-medium, rgba(128,128,128,.35));border-radius:6px;background:none;color:var(--text-secondary);font:inherit;font-size:.75rem;text-align:left;cursor:pointer}
.email-icon-picker-default:hover{color:var(--title-color);border-color:var(--text-secondary)}
.email-icon-picker-default[aria-pressed="true"]{background:var(--accent-tint-bg);color:var(--title-color);border-style:solid;border-color:transparent}
.email-icon-picker-grid{display:grid;grid-template-columns:repeat(6, 1fr);gap:4px;max-height:220px;overflow-y:auto}
.email-icon-picker-tile{display:grid;place-items:center;width:100%;aspect-ratio:1;padding:0;border:1px solid transparent;border-radius:6px;background:none;color:var(--text-secondary);cursor:pointer}
.email-icon-picker-tile:hover{background:var(--hover-bg);color:var(--title-color)}
.email-icon-picker-tile.selected{background:var(--accent-tint-bg);color:var(--title-color)}
.email-icon-picker-tile .email-group-icon{width:17px;height:17px}
.email-icon-picker-hint{font-size:.6875rem;line-height:1.4;color:var(--text-tertiary);overflow-wrap:anywhere}
.email-sort-existing-header{display:flex;flex-direction:column;gap:10px;min-width:0;max-width:100%}
.email-sort-existing-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0;max-width:100%}
.email-popover-sublabel{padding:4px 8px 2px;font-size:.6875rem;color:var(--text-secondary);overflow-wrap:anywhere}
.email-category-basis{color:var(--text-secondary)}
.email-classification-status{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 12px;font-size:0.6875rem;color:var(--text-secondary);border-bottom:1px solid var(--border-light)}
.email-classification-selection{margin-top:8px;padding:10px 12px;border:1px solid var(--border-light);border-radius:var(--radius, 6px);background:var(--container-color)}
.email-classification-selection-bar{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.email-classification-selection-list{display:grid;max-height:240px;overflow:auto;padding:4px 0}
.email-classification-selection label{display:flex;align-items:center;gap:8px;font-size:0.75rem;padding:4px 0}
.email-classification-selection label span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
`

export function injectStyles(): () => void {
  const id = 'notes-email-plugin-styles'
  let el = document.getElementById(id) as HTMLStyleElement | null
  if (!el) {
    el = document.createElement('style')
    el.id = id
    document.head.appendChild(el)
  }
  el.textContent = CSS
  return () => {
    if (document.getElementById(id) === el) el.remove()
  }
}
