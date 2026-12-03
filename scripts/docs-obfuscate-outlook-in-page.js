/**
 * Inject into the Myelin page (Cursor browser CDP → Runtime.evaluate) before
 * documentation screenshots that show the Dashboard / Planning calendar.
 *
 * Outlook / Graph events are not stored in MySQL — anonymize-demo-data.mjs cannot
 * rewrite their titles. This blurs/masks event text and common Outlook-looking labels.
 *
 * Usage (agent / DevTools console):
 *   copy this file's IIFE and evaluate it on the page before browser_take_screenshot.
 *
 * To undo: location.reload()
 */
(function obfuscateOutlookForDocs() {
  var STYLE_ID = 'myelin-docs-obfuscate-outlook';
  if (document.getElementById(STYLE_ID)) return 'already-applied';

  var style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = [
    /* react-big-calendar + common event chips */
    '.rbc-event, .rbc-event-content, .rbc-addons-dnd-row-body .rbc-event,',
    '[class*="calendar"] [class*="event"], [data-outlook="1"],',
    /* Dashboard week grid event buttons often expose full title in text */
    'button[class*="event"], .fc-event, .fc-event-title {',
    '  filter: blur(7px) !important;',
    '  user-select: none !important;',
    '}',
    /* Keep layout but hide readable glyphs as a second layer */
    '.rbc-event-content, .fc-event-title {',
    '  color: transparent !important;',
    '  text-shadow: 0 0 10px rgba(255,255,255,0.55) !important;',
    '}',
  ].join('\n');
  document.head.appendChild(style);

  /** Replace visible event button labels that include person names / Outlook subjects */
  var buttons = Array.prototype.slice.call(document.querySelectorAll('button'));
  var masked = 0;
  buttons.forEach(function (btn) {
    var text = String(btn.textContent || '');
    if (!text) return;
    var looksLikeCalendarChip =
      /\d{1,2}:\d{2}\s*(AM|PM)/i.test(text) ||
      text.indexOf('📅') !== -1 ||
      text.indexOf('🍽️') !== -1 ||
      /Lunch Break|Outlook|Busy|Performance Review/i.test(text);
    if (!looksLikeCalendarChip) return;
    btn.setAttribute('data-outlook-obfuscated', '1');
    btn.style.filter = 'blur(7px)';
    btn.style.userSelect = 'none';
    if (btn.childNodes.length === 1 && btn.childNodes[0].nodeType === 3) {
      btn.textContent = 'Busy · calendar event';
    }
    masked += 1;
  });

  return 'outlook-obfuscation-applied; blurredChips=' + masked;
})();
