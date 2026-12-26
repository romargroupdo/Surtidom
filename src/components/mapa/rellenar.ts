const puestos = new WeakMap<Element, string>();
/** Llena un campo con lo que encontró el mapa, sin pisar lo que la persona escribió. Con `siempre`, solo respeta lo que está escribiendo ahora. */
export function rellenar(zona: Element | null | undefined, nombre: string, valor: string, siempre = false) {
  const c = zona?.querySelector<HTMLInputElement>(`input[name="${nombre}"]`);
  if (!c || c.value === valor) return;
  if (siempre ? !valor || c === document.activeElement : c.value.trim() && c.value !== puestos.get(c)) return;
  puestos.set(c, valor);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(c, valor);
  c.dispatchEvent(new Event("input", { bubbles: true }));
}
