// Song titles as a guest would say them: "Dreams", not "Dreams - 2004 Remaster".
// Only what says which pressing it is goes; "Live", "Acoustic" and the like stay.
const PRESSING = String.raw`(?![^()\[\]]*\b(?:live|acoustic|session|demo|mix|remix)\b)[^()\[\]]*\b(?:remaster(?:ed)?|(?:deluxe|anniversary|expanded) (?:edition|version))\b[^()\[\]]*`;
const AT_THE_END = new RegExp(String.raw`\s*(?:[-–—]\s+(?!.*\s[-–—]\s)${PRESSING}|\(${PRESSING}\)|\[${PRESSING}\])\s*$`, 'i');

export function spoken(title) {
  return title.replace(AT_THE_END, '') || title;
}
