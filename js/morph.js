// Updates what's on screen to match new HTML, changing only what differs.
// Photos don't flash, scrolling stays put, and the keyboard stays up.
export function morph(el, html) {
  const next = el.cloneNode(false);
  next.innerHTML = html;
  children(el, next);
}
function children(a, b) {
  const want = [...b.childNodes];
  want.forEach((n, i) => {
    const old = a.childNodes[i];
    if (!old) a.append(n);
    else if (old.nodeType !== n.nodeType || old.nodeName !== n.nodeName || old.id !== n.id) old.replaceWith(n);
    else if (n.nodeType !== 1) { if (old.data !== n.data) old.data = n.data; }
    else if (!old.isEqualNode(n)) node(old, n);
    else value(old, n);
  });
  while (a.childNodes.length > want.length) a.lastChild.remove();
}
function node(a, b) {
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value: v } of b.attributes) if (a.getAttribute(name) !== v) a.setAttribute(name, v);
  children(a, b);
  value(a, b);
}
function value(a, b) {
  const fields = a.matches('input,textarea') ? [[a, b]] : [];
  if (!fields.length && a.querySelector('input,textarea')) {
    const from = b.querySelectorAll('input,textarea');
    a.querySelectorAll('input,textarea').forEach((f, i) => fields.push([f, from[i]]));
  }
  for (const [f, g] of fields) if (g && f.value !== g.value) f.value = g.value;
}
