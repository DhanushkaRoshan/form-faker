let lastRightClickedElement = null;

document.addEventListener("contextmenu", (e) => {
  const el = e.target;
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable) {
    lastRightClickedElement = el;
    browser.runtime.sendMessage({
      action: "field-detected",
      fieldInfo: getFieldInfo(el),
    });
  }
}, true);

function getFieldInfo(element) {
  return {
    name: element.name || "",
    id: element.id || "",
    type: element.type || element.tagName.toLowerCase(),
    placeholder: element.placeholder || "",
    autocomplete: element.autocomplete || "",
    label: element.labels?.[0]?.textContent?.trim() || element.getAttribute("aria-label") || "",
  };
}

function isFillable(el) {
  if (!el) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === "TEXTAREA") return !el.readOnly && !el.disabled;
  if (el.tagName !== "INPUT") return false;
  const blocked = ["hidden", "submit", "button", "reset", "checkbox", "radio", "file", "image"];
  return !blocked.includes(el.type) && !el.readOnly && !el.disabled;
}

function getFocusedField() {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return isFillable(el) ? el : null;
}

function fillElement(element, value) {
  if (element.isContentEditable) {
    element.textContent = value;
    element.dispatchEvent(new Event("input", { bubbles: true }));
  } else {
    setNativeValue(element, value);
  }
}

function setNativeValue(element, value) {
  const proto = element.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;

  if (setter) setter.call(element, value);
  else element.value = value;

  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

function getEditableFields() {
  const selector = [
    'input:not([type="hidden"]):not([type="submit"]):not([type="button"])',
    ':not([type="reset"]):not([type="checkbox"]):not([type="radio"])',
    ':not([type="file"]):not([type="image"]):not([readonly]):not([disabled])',
  ].join("");
  const elements = document.querySelectorAll(
    `${selector}, textarea:not([readonly]):not([disabled])`
  );

  return Array.from(elements).map((el, i) => ({ ...getFieldInfo(el), index: i }));
}

browser.runtime.onMessage.addListener((message) => {
  if (message.action === "fill-field" && lastRightClickedElement) {
    fillElement(lastRightClickedElement, message.value);
  }

  if (message.action === "get-focused-field") {
    const el = getFocusedField();
    return Promise.resolve(el ? getFieldInfo(el) : null);
  }

  if (message.action === "fill-focused-field") {
    const el = getFocusedField();
    if (el) fillElement(el, message.value);
  }

  if (message.action === "get-all-fields") {
    return Promise.resolve(getEditableFields());
  }

  if (message.action === "fill-all-fields") {
    const elements = document.querySelectorAll(
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="image"]):not([readonly]):not([disabled]), textarea:not([readonly]):not([disabled])'
    );
    message.values.forEach(({ index, value }) => {
      if (elements[index]) setNativeValue(elements[index], value);
    });
  }
});
