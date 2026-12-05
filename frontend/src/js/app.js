/* ==========================================================
   ESTADO Y ARRANQUE
   ========================================================== */

const APP_FONT_URL =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&display=swap";

function installAppFonts() {
  document
    .querySelectorAll('link[href*="fonts.googleapis.com"]')
    .forEach((link) => {
      if (link.href !== APP_FONT_URL && !link.href.includes("Material+Symbols"))
        link.remove();
    });
  if (!document.querySelector(`link[href="${APP_FONT_URL}"]`)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = APP_FONT_URL;
    document.head.appendChild(link);
  }
}

function iconSvg(path, className = "") {
  const iconNames = {
    "M4 10.5 12 4l8 6.5v7.2a1.3 1.3 0 0 1-1.3 1.3H5.3A1.3 1.3 0 0 1 4 17.7z M8 19v-5h8v5 M8 10h.01 M12 10h.01 M16 10h.01":
      "storefront",
    "M20 21a8 8 0 0 0-16 0 M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8": "person",
    "M12 5v14 M5 12h14": "add",
    "M5 12h14": "remove",
    "M5 12h14 M13 6l6 6-6 6": "arrow_forward",
    "M6 6l12 12 M18 6 6 18": "close",
  };
  const iconName = iconNames[path] || "circle";
  return `<span class="material-symbols-rounded ${className}" aria-hidden="true">${iconName}</span>`;
}

function installSvgIcons() {
  const brandIcon = document.querySelector(".brand-mark");
  if (brandIcon) {
    brandIcon.innerHTML =
      '<img class="brand-svg" src="icons/icono-app.svg" alt="" aria-hidden="true">';
  }
  document.querySelectorAll(".site-auth-logo").forEach((logo) => {
    logo.innerHTML =
      '<img class="auth-logo-svg" src="icons/icono-app.svg" alt="" aria-hidden="true">';
  });
  document.querySelectorAll(".btn-plus").forEach((button) => {
    button.innerHTML = iconSvg("M12 5v14 M5 12h14");
  });
  document.querySelectorAll(".btn-minus").forEach((button) => {
    button.innerHTML = iconSvg("M5 12h14");
  });
  document.querySelectorAll(".add-icon").forEach((icon) => {
    icon.innerHTML = iconSvg("M12 5v14 M5 12h14");
  });
  document.querySelectorAll(".btn-arrow").forEach((arrow) => {
    arrow.innerHTML = iconSvg("M5 12h14 M13 6l6 6-6 6");
  });
  document.querySelectorAll(".item-remove-btn span").forEach((remove) => {
    remove.innerHTML =
      '<svg class="remove-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  });
}

installAppFonts();
installSvgIcons();

let STATE = {
  config: { tipos: [], bebidas: [] },
  pendientes: [],
  completados: [],
  resumenSemanal: [],
  cierresDiarios: [],
  diasConInventario: [],
  inventario: [],
  semanaActual: "",
  semanaActualLabel: "",
  fechaOperativa: "",
  fechaOperativaLabel: "",
  pedidosTamalesAbiertos: false,
  pedidosBebidasAbiertos: false,
};
let chartsReady = false;

let creatingPedido = false;
let editingPedidoId = null;
let editingOriginalItems = null;
let appDialogResolver = null;
let toastTimer = null;
let appDataLoaded = false;
let pedidosActivosRefreshInFlight = false;
let pedidosActivosRefreshFailed = false;

google.charts.load("current", { packages: ["corechart"] });
google.charts.setOnLoadCallback(() => {
  chartsReady = true;
  if (STATE.resumenSemanal.length) drawChart();
});

function initApp() {
  installSvgIcons();
  setupNav();
  window.setInterval(() => {
    if (
      document.visibilityState === "visible" &&
      document.getElementById("view-activos")?.classList.contains("active")
    ) {
      actualizarPedidosActivos();
    }
  }, 20000);
  document.addEventListener("visibilitychange", () => {
    if (
      document.visibilityState === "visible" &&
      document.getElementById("view-activos")?.classList.contains("active")
    ) {
      actualizarPedidosActivos();
    }
  });
  setupAppDialog();
  setupForm();
  setupModal();

  const btnGuardarInv = document.getElementById("guardarInventarioBtn");
  if (btnGuardarInv) {
    btnGuardarInv.addEventListener("click", guardarInventario);
  }

  const btnCerrarInventarios = document.getElementById(
    "cerrarInventariosAnterioresBtn",
  );
  if (btnCerrarInventarios) {
    btnCerrarInventarios.addEventListener("click", async () => {
      const confirmar = await showAppDialog({
        title: "Cerrar inventarios anteriores",
        message:
          "Se cerrarán los registros de inventario con fecha anterior a hoy. Se conserva el historial de pedidos y el inventario de hoy no cambia.",
        confirmText: "Cerrar anteriores",
        showCancel: true,
      });
      if (!confirmar) return;
      try {
        const cerrados = await postAndSync("cerrarInventariosAnteriores");
        showToast(
          cerrados
            ? `Se cerraron ${cerrados} registros de inventario anteriores.`
            : "No había inventarios anteriores abiertos.",
        );
      } catch (err) {
        onError(err);
      }
    });
  }
  setupConfig();

  if (window.SUPABASE_AUTH_CLIENT?.auth) {
    window.SUPABASE_AUTH_CLIENT.auth.getSession().then(({ data }) => {
      if (data?.session) {
        cargarTodo();
      }
    });
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp);
} else {
  initApp();
}

function setConnStatus(text, cls) {
  const el = document.getElementById("connStatus");
  if (!el) return;
  el.textContent = text;
  el.className = "conn-status" + (cls ? " " + cls : "");
}

function setupNav() {
  const navItems = document.querySelectorAll(".nav-item[data-view]");
  navItems.forEach((btn) => {
    btn.addEventListener("click", () => {
      navItems.forEach((item) => {
        item.classList.toggle("active", item.dataset.view === btn.dataset.view);
      });
      document
        .querySelectorAll(".view")
        .forEach((v) => v.classList.remove("active"));
      const targetView = document.getElementById("view-" + btn.dataset.view);
      if (targetView) {
        targetView.classList.add("active");
      }
      if (btn.dataset.view === "activos") actualizarPedidosActivos();
      if (document.querySelector(".app")?.classList.contains("drawer-open")) {
        setMobileNavOpen(false);
      }
    });
  });

  const toggleButton = document.getElementById("menuToggleBtn");
  const closeButton = document.getElementById("closeNavDrawer");
  const backdrop = document.getElementById("drawerBackdrop");

  toggleButton?.addEventListener("click", () => {
    const isOpen = toggleButton.getAttribute("aria-expanded") === "true";
    setMobileNavOpen(!isOpen);
  });
  closeButton?.addEventListener("click", () => setMobileNavOpen(false));
  backdrop?.addEventListener("click", () => setMobileNavOpen(false));
  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      document.querySelector(".app")?.classList.contains("drawer-open")
    ) {
      setMobileNavOpen(false);
    }
  });
}

function setMobileNavOpen(isOpen) {
  const app = document.querySelector(".app");
  const toggleButton = document.getElementById("menuToggleBtn");
  const drawer = document.getElementById("mobileNavDrawer");
  if (!app || !toggleButton || !drawer) return;

  app.classList.toggle("drawer-open", isOpen);
  toggleButton.setAttribute("aria-expanded", String(isOpen));
  toggleButton.setAttribute("aria-label", isOpen ? "Cerrar menú" : "Abrir menú");
  drawer.setAttribute("aria-hidden", String(!isOpen));
  if (isOpen) {
    drawer.removeAttribute("inert");
    drawer.querySelector(".nav-item")?.focus();
  } else {
    drawer.setAttribute("inert", "");
    toggleButton.focus();
  }
}

async function cargarTodo() {
  showLoading("Conectando con tu negocio…", "Cargando pedidos e inventario.");
  try {
    setConnStatus("Sincronizando…");
    const data = await apiGet("dashboard");
    onDataLoaded(data);
    setConnStatus("Conectado", "ok");
  } catch (err) {
    onError(err);
    setConnStatus("Sin conexión", "error");
  } finally {
    hideLoading();
  }
}

function onDataLoaded(data) {
  if (!data) return;
  appDataLoaded = true;
  STATE.config = data.config || { tipos: [], bebidas: [] };
  STATE.pendientes = data.pendientes || [];
  STATE.completados = data.completados || [];
  STATE.resumenSemanal = data.resumenSemanal || [];
  STATE.cierresDiarios = data.cierresDiarios || [];
  STATE.diasConInventario = data.diasConInventario || [];
  STATE.inventario = data.inventario || [];
  STATE.semanaActual = data.semanaActual || "";
  STATE.semanaActualLabel = data.semanaActualLabel || "";
  STATE.fechaOperativa = data.fechaOperativa || "";
  STATE.fechaOperativaLabel = data.fechaOperativaLabel || "";
  STATE.pedidosTamalesAbiertos = Boolean(data.pedidosTamalesAbiertos);
  STATE.pedidosBebidasAbiertos = Boolean(data.pedidosBebidasAbiertos);

  const weekChip = document.getElementById("currentWeekChip");
  if (weekChip) {
    const weekNumber = STATE.semanaActualLabel.match(/Semana\s+(\d+)/i)?.[1];
    weekChip.textContent = weekNumber
      ? `SEM ${weekNumber}`
      : STATE.semanaActualLabel;
    weekChip.title = STATE.semanaActualLabel;
    weekChip.setAttribute("aria-label", STATE.semanaActualLabel);
  }

  const invLabel = document.getElementById("inventarioDiaLabel");
  if (invLabel) invLabel.textContent = data.fechaOperativaLabel || "hoy";

  if (!document.querySelector("#itemsList .item-row")) addItemRow();
  else refreshItemRowOptions();

  renderPedidosActivos();
  renderInventario();
  renderDashboardStats();
  renderChartMonthFilter();
  renderInvestCurrent();
  renderHistorico();
  renderConfig();
  refreshFormState();
  installSvgIcons();
  if (chartsReady) drawChart();
}

async function actualizarPedidosActivos() {
  if (!appDataLoaded || pedidosActivosRefreshInFlight) return;
  pedidosActivosRefreshInFlight = true;
  try {
    STATE.pendientes = await apiGet("pedidos", { estado: "Pendiente" });
    renderPedidosActivos();
    renderDashboardStats();
    if (pedidosActivosRefreshFailed) setConnStatus("Conectado", "ok");
    pedidosActivosRefreshFailed = false;
  } catch (err) {
    console.error("No se pudieron actualizar los pedidos activos.", err);
    setConnStatus("Error de red", "error");
    if (!pedidosActivosRefreshFailed) {
      showToast(
        "No se pudieron actualizar los pedidos activos. Revisa la conexión.",
      );
    }
    pedidosActivosRefreshFailed = true;
  } finally {
    pedidosActivosRefreshInFlight = false;
  }
}

function onError(err) {
  console.error(err);
  return showAppDialog({
    title: "No se pudo completar",
    message: err && err.message ? err.message : String(err),
    confirmText: "Entendido",
  });
}

function setupAppDialog() {
  const confirmBtn = document.getElementById("appDialogConfirm");
  if (confirmBtn) {
    confirmBtn.addEventListener("click", () => closeAppDialog(true));
  }
  const cancelBtn = document.getElementById("appDialogCancel");
  if (cancelBtn) {
    cancelBtn.addEventListener("click", () => closeAppDialog(false));
  }
  const overlay = document.getElementById("appDialogOverlay");
  if (overlay) {
    overlay.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeAppDialog(false);
    });
  }
}

function showAppDialog({
  title,
  message,
  confirmText = "Aceptar",
  cancelText = "Cancelar",
  showCancel = false,
  danger = false,
}) {
  if (appDialogResolver) closeAppDialog(false);

  const titleEl = document.getElementById("appDialogTitle");
  if (titleEl) titleEl.textContent = title;
  const msgEl = document.getElementById("appDialogMessage");
  if (msgEl) msgEl.textContent = message;

  const cancelButton = document.getElementById("appDialogCancel");
  if (cancelButton) {
    cancelButton.textContent = cancelText;
    cancelButton.hidden = !showCancel;
  }

  const confirmButton = document.getElementById("appDialogConfirm");
  if (confirmButton) {
    confirmButton.textContent = confirmText;
    confirmButton.classList.toggle("btn-danger", danger);
  }

  const overlay = document.getElementById("appDialogOverlay");
  if (overlay) {
    overlay.hidden = false;
    requestAnimationFrame(() => confirmButton?.focus());
  }

  return new Promise((resolve) => {
    appDialogResolver = resolve;
  });
}

function closeAppDialog(confirmed) {
  if (!appDialogResolver) return;
  const overlay = document.getElementById("appDialogOverlay");
  if (overlay) overlay.hidden = true;
  const resolve = appDialogResolver;
  appDialogResolver = null;
  resolve(confirmed);
}

function showLoading(title, message) {
  const titleEl = document.getElementById("loadingTitle");
  if (titleEl) titleEl.textContent = title;
  const msgEl = document.getElementById("loadingMessage");
  if (msgEl) msgEl.textContent = message;
  const overlay = document.getElementById("loadingOverlay");
  if (overlay) overlay.hidden = false;
}

function hideLoading() {
  const overlay = document.getElementById("loadingOverlay");
  if (overlay) overlay.hidden = true;
}

function showToast(message) {
  const toast = document.getElementById("appToast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3500);
}

function actionFeedback(action) {
  const messages = {
    crearPedido: [
      "Creando comanda…",
      "Guardando pedido y reservando inventario.",
      "Comanda creada.",
    ],
    editarPedido: [
      "Guardando cambios…",
      "Actualizando pedido e inventario.",
      "Comanda actualizada.",
    ],
    completarPedido: [
      "Registrando pago…",
      "Actualizando estado y ganancias.",
      "Pago registrado.",
    ],
    eliminarPedido: [
      "Cancelando pedido…",
      "Devolviendo piezas al inventario.",
      "Pedido cancelado.",
    ],
    guardarInventario: [
      "Guardando inventario…",
      "Actualizando existencias del día.",
      "Inventario guardado.",
    ],
    guardarCierreDiario: [
      "Guardando cierre…",
      "Registrando inversión de la jornada.",
      "Cierre diario guardado.",
    ],
    cambiarEstadoPedidos: [
      "Actualizando menú…",
      "Cambiando disponibilidad para clientes.",
      "Disponibilidad actualizada.",
    ],
    guardarConfig: [
      "Guardando catálogo…",
      "Actualizando variedades y precios.",
      "Catálogo guardado.",
    ],
  };
  return (
    messages[action] || [
      "Guardando…",
      "Actualizando información.",
      "Cambios guardados.",
    ]
  );
}

async function syncAfterAction(action) {
  const accionesParciales = [
    "crearPedido",
    "editarPedido",
    "eliminarPedido",
    "guardarInventario",
    "guardarConfig",
  ];

  if (!accionesParciales.includes(action)) {
    onDataLoaded(await apiGet("dashboard"));
    return;
  }

  if (action === "guardarInventario") {
    const data = await apiGet("dashboard");
    onDataLoaded(data);
    return;
  }

  if (action === "guardarConfig") {
    const [config, inventario] = await Promise.all([
      apiGet("config"),
      apiGet("inventario", { fecha: STATE.fechaOperativa }),
    ]);
    STATE.config = config;
    STATE.inventario = inventario;
    refreshItemRowOptions();
    renderConfig();
    renderInventario();
    refreshFormState();
    return;
  }

  const [pedidos, inventario] = await Promise.all([
    apiGet("pedidos"),
    apiGet("inventario", { fecha: STATE.fechaOperativa }),
  ]);
  STATE.pendientes = pedidos.filter((p) => p.estado === "Pendiente");
  STATE.completados = pedidos.filter((p) => p.estado === "Completado");
  STATE.inventario = inventario;
  renderPedidosActivos();
  renderInventario();
  renderDashboardStats();
  refreshFormState();
}

async function postAndSync(action, payload) {
  const [loadingTitle, loadingMessage, successMessage] = actionFeedback(action);
  showLoading(loadingTitle, loadingMessage);
  setConnStatus("Sincronizando…");
  try {
    const data = await apiPost(action, payload);
    await syncAfterAction(action);
    setConnStatus("Conectado", "ok");
    showToast(successMessage);
    return data;
  } catch (err) {
    setConnStatus("Error de sincronización", "error");
    throw err;
  } finally {
    hideLoading();
  }
}
