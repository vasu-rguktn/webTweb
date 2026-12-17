/**
 * Computes CSS specificity triplet [ids, classesAttrsPseudos, elementsPseudoElements]
 * (or 4-tuple [0, ids, classes, elements] for non-inline selectors).
 * Handles *, combinators, and :where() = 0; :is()/:not()/:has() take max inner argument.
 */
export function computeSpecificity(selector) {
  const clean = String(selector || '').trim();
  if (!clean) return [0, 0, 0, 0];

  // Handle selector list: take highest specificity
  if (clean.includes(',') && !clean.includes('(')) {
    return clean
      .split(',')
      .map((s) => computeSpecificity(s))
      .sort(compareSpecificity)
      .pop();
  }

  let s = clean;
  let ids = 0;
  let classes = 0;
  let elements = 0;

  // Handle :where(...) -> 0 specificity
  s = s.replace(/:where\([^)]*\)/g, '');

  // Handle :is(...), :not(...), :has(...) -> max specificity of arguments
  const fnRegex = /:(?:is|not|has)\(([^)]*)\)/g;
  let m;
  while ((m = fnRegex.exec(s)) !== null) {
    const args = m[1].split(',').map((a) => computeSpecificity(a));
    const best = args.sort(compareSpecificity).pop() || [0, 0, 0, 0];
    ids += best[1];
    classes += best[2];
    elements += best[3];
  }
  s = s.replace(fnRegex, '');

  // Pseudo-elements (::before, ::after, etc.)
  const pseudoEls = s.match(/::[a-zA-Z-]+/g) || [];
  elements += pseudoEls.length;
  s = s.replace(/::[a-zA-Z-]+/g, '');

  // Attribute selectors [...]
  const attrs = s.match(/\[[^\]]+\]/g) || [];
  classes += attrs.length;
  s = s.replace(/\[[^\]]+\]/g, '');

  // ID selectors #id
  const idMatches = s.match(/#[a-zA-Z_-][\w-]*/g) || [];
  ids += idMatches.length;
  s = s.replace(/#[a-zA-Z_-][\w-]*/g, '');

  // Class selectors .class
  const clsMatches = s.match(/\.[a-zA-Z_-][\w-]*/g) || [];
  classes += clsMatches.length;
  s = s.replace(/\.[a-zA-Z_-][\w-]*/g, '');

  // Pseudo-classes :hover, :nth-child(...)
  const pseudoCls = s.match(/:[a-zA-Z-]+(?:\([^)]*\))?/g) || [];
  classes += pseudoCls.length;
  s = s.replace(/:[a-zA-Z-]+(?:\([^)]*\))?/g, '');

  // Remaining type selectors (ignore * and combinators > + ~)
  const typeMatches = s.replace(/[*>+~]/g, ' ').trim().split(/\s+/).filter(Boolean);
  elements += typeMatches.length;

  return [0, ids, classes, elements];
}

export function compareSpecificity(a, b) {
  for (let i = 0; i < 4; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

export function formatSpecificity(spec) {
  return `(${spec.join(', ')})`;
}
