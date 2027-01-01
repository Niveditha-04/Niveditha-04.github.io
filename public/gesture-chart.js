// Escape closes an open box of values until the pointer or focus moves on.
document.querySelectorAll(".gesture-chart .stop").forEach((stop) => {
  const close = (on) => stop.classList.toggle("is-closed", on);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(true); });
  ["pointerleave", "focusout"].forEach((type) => stop.addEventListener(type, () => close(false)));
});
