/* ==========================================================
   NUEVO PEDIDO / EDICIÓN DE PEDIDO
   ========================================================== */

let activosOriginFilter = "todos";

function addItemRow(presetTipo, presetCantidad) {
  const list = document.getElementById("itemsList");
  const row = document.createElement("div");
  row.className = "item-row";

  row.innerHTML = `
    <div class="item-row-main">
      <div class="item-product">
        <span class="material-symbols-rounded item-product-icon" aria-hidden="true">restaurant</span>
        <div class="item-type-group">
          <select class="item-tipo" aria-label="Tipo de producto">${optionsHTML()}</select>
          <div class="item-hint"></div>
        </div>
      </div>
      <div class="item-row-actions">
        <div class="cant-control">
          <button type="button" class="btn-minus" aria-label="Disminuir cantidad">−</button>
          <input type="number" class="item-cant" min="1" step="1" value="${presetCantidad || 1}" aria-label="Cantidad">
          <button type="button" class="btn-plus" aria-label="Aumentar cantidad">+</button>
        </div>
        <button type="button" class="item-remove-btn" aria-label="Quitar producto">
          <span aria-hidden="true"></span>
        </button>
      </div>
    </div>
  `;

  if (presetTipo) {
    const sel = row.querySelector(".item-tipo");
    if ([...sel.options].some((o) => o.value === presetTipo)) {
      sel.value = presetTipo;
    }
  }

  row.querySelector(".item-remove-btn").addEventListener("click", () => {
    row.remove();
    refreshFormState();
  });

  const input = row.querySelector(".item-cant");
  input.addEventListener("input", refreshFormState);
  row.querySelector(".item-tipo").addEventListener("change", refreshFormState);

  row.querySelector(".btn-minus").addEventListener("click", () => {
    input.value = Math.max(1, Math.round(Number(input.value) || 0) - 1);
    refreshFormState();
  });

  row.querySelector(".btn-plus").addEventListener("click", () => {
    input.value = Math.max(1, Math.round(Number(input.value) || 0) + 1);
    refreshFormState();
  });

  list.appendChild(row);
  enhanceCustomSelect(row.querySelector(".item-tipo"));
  installSvgIcons();
  refreshFormState();
}

function optionsHTML() {
  const productos = [
    ...(STATE.config.tipos || []).map((item) => ({
      ...item,
      categoria: "tamal",
    })),
    ...(STATE.config.bebidas || [])
      .filter(
        (bebida) =>
          bebida.activo ||
          (editingOriginalItems || []).some(
            (item) => item.tipo === bebida.tipo,
          ),
      )
      .map((item) => ({ ...item, categoria: "bebida" })),
  ];
  return productos
    .map((item) => {
      const precio = Number(item.precio || 0);
      const prefix = item.categoria === "bebida" ? "Bebida · " : "";
      const label = `${prefix}${item.tipo} ($${precio})`;
      return `<option value="${escapeHtml(item.tipo)}" data-product-label="${escapeHtml(prefix + item.tipo)}" data-price="${precio}">${escapeHtml(label)}</option>`;
    })
    .join("");
}

function precioDeTipo(tipo) {
  const t = [
    ...(STATE.config.tipos || []),
    ...(STATE.config.bebidas || []),
  ].find((x) => x.tipo === tipo);
  return t ? Number(t.precio) || 0 : 0;
}

function refreshItemRowOptions() {
  document.querySelectorAll(".item-tipo").forEach((sel) => {
    const current = sel.value;
    sel.innerHTML = optionsHTML();
    if ([...sel.options].some((o) => o.value === current)) sel.value = current;
    refreshCustomSelect(sel);
  });
  refreshFormState();
}

function refreshFormState() {
  let cantidadTotal = 0;
  let total = 0;
  let hayExcedente = false;
  let hayInventarioSinRegistrar = false;
  let hayCantidadNoEntera = false;
  const rows = [...document.querySelectorAll("#itemsList .item-row")];
  const cantidadPorTipo = new Map();
  const disponiblePorTipo = new Map();

  rows.forEach((row) => {
    const tipo = row.querySelector(".item-tipo").value;
    const cantidadInput = row.querySelector(".item-cant").value;
    const cantidad = Number(cantidadInput || 0);
    cantidadTotal += cantidad;
    total += cantidad * precioDeTipo(tipo);

    if (cantidadInput !== "" && !Number.isInteger(cantidad)) {
      hayCantidadNoEntera = true;
    }
    cantidadPorTipo.set(tipo, (cantidadPorTipo.get(tipo) || 0) + cantidad);
  });

  rows.forEach((row) => {
    const tipo = row.querySelector(".item-tipo").value;
    const hint = row.querySelector(".item-hint");
    const plusButton = row.querySelector(".btn-plus");
    const inv = (STATE.inventario || []).find((item) => item.tipo === tipo);
    if (!inv || !inv.configurado) {
      hint.textContent = "Sin registrar";
      hint.className = "item-hint item-hint-error";
      hint.title = "Registra las existencias de este producto en Inventario.";
      if (plusButton) plusButton.disabled = true;
      if (cantidadPorTipo.get(tipo) > 0) {
        hayExcedente = true;
        hayInventarioSinRegistrar = true;
      }
      return;
    }

    if (!disponiblePorTipo.has(tipo)) {
      const reservadoOriginal = (editingOriginalItems || [])
        .filter((item) => item.tipo === tipo)
        .reduce((sum, item) => sum + Number(item.cantidad || 0), 0);
      disponiblePorTipo.set(
        tipo,
        Number(inv.disponible || 0) + reservadoOriginal,
      );
    }

    const disponible = disponiblePorTipo.get(tipo);
    const solicitado = cantidadPorTipo.get(tipo) || 0;
    const restante = Math.max(disponible - solicitado, 0);
    if (plusButton) plusButton.disabled = solicitado >= disponible;
    if (disponible === 0) {
      hint.textContent = "Sin stock";
      hint.className = "item-hint item-hint-error";
      hint.title = "No quedan existencias para este producto.";
      if (solicitado > 0) hayExcedente = true;
    } else if (solicitado > disponible) {
      hint.textContent = "Excede existencias";
      hint.className = "item-hint item-hint-error";
      hint.title = `Hay ${disponible} disponibles y el pedido solicita ${solicitado}.`;
      hayExcedente = true;
    } else if (restante === 0) {
      hint.textContent = disponible > 0 ? "0 restantes" : "Sin stock";
      hint.className = "item-hint item-hint-empty";
      hint.title = disponible > 0
        ? `Las ${solicitado} unidades disponibles están incluidas en este pedido.`
        : "No quedan existencias para este producto.";
    } else {
      hint.textContent = `${restante} restante${restante === 1 ? "" : "s"}`;
      hint.className = "item-hint";
      hint.title = `${restante} unidades quedan disponibles después de este pedido.`;
    }
  });

  // Actualizar resumen lateral integrado
  const countBadge = document.getElementById("summaryItemCount");
  if (countBadge) {
    countBadge.textContent = `${cantidadTotal} ${cantidadTotal === 1 ? "pza" : "pzas"}`;
  }

  const breakdown = document.getElementById("summaryItemsBreakdown");
  if (breakdown) {
    const entries = [...cantidadPorTipo.entries()].filter(([, qty]) => qty > 0);
    if (!entries.length) {
      breakdown.innerHTML =
        '<li class="summary-empty">Agrega productos para ver el resumen de tu pedido.</li>';
    } else {
      breakdown.innerHTML = entries
        .map(([tipo, qty]) => {
          const subtotal = qty * precioDeTipo(tipo);
          return `<li>
            <span>${escapeHtml(tipo)} <span class="summary-line-qty">×${qty}</span></span>
            <span class="mono price-value">$${subtotal.toFixed(Number.isInteger(subtotal) ? 0 : 2)}</span>
          </li>`;
        })
        .join("");
    }
  }

  document.getElementById("totalEstimado").textContent =
    "$" + total.toFixed(Number.isInteger(total) ? 0 : 2);

  const warning = document.getElementById("pedidoWarning");
  const btn = document.getElementById("crearPedidoBtn");
  if (hayCantidadNoEntera) {
    warning.hidden = false;
    warning.textContent =
      "La cantidad de cada producto debe ser un número entero.";
    btn.disabled = true;
  } else if (hayExcedente) {
    warning.hidden = false;
    warning.textContent = hayInventarioSinRegistrar
      ? "Registra el inventario o ajusta las cantidades antes de crear el pedido."
      : "Quita los productos sin stock o reduce las cantidades solicitadas.";
    btn.disabled = true;
  } else {
    warning.hidden = true;
    btn.disabled = false;
  }
}

function setupForm() {
  document
    .getElementById("addItemBtn")
    .addEventListener("click", () => addItemRow());
  document
    .getElementById("crearPedidoBtn")
    .addEventListener("click", guardarPedido);
  document
    .getElementById("cancelEditBtn")
    .addEventListener("click", cancelarEdicion);

  // Filtros de Pedidos Activos
  document
    .getElementById("activosSearchInput")
    ?.addEventListener("input", renderPedidosActivos);
  document.querySelectorAll("[data-origin-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll("[data-origin-filter]")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activosOriginFilter = btn.dataset.originFilter;
      renderPedidosActivos();
    });
  });
}

async function guardarPedido() {
  if (creatingPedido) return;

  const cliente = document.getElementById("clienteInput").value.trim();
  if (!cliente) {
    await showAppDialog({
      title: "Falta el nombre del cliente",
      message: "Escribe el nombre para poder crear la comanda.",
      confirmText: "Entendido",
    });
    return;
  }

  const items = [];
  let cantidadNoEntera = false;
  document.querySelectorAll("#itemsList .item-row").forEach((r) => {
    const tipo = r.querySelector(".item-tipo").value;
    const cantidadInput = r.querySelector(".item-cant").value;
    const cantidad = Number(cantidadInput || 0);
    if (cantidadInput !== "" && !Number.isInteger(cantidad)) {
      cantidadNoEntera = true;
      return;
    }
    if (cantidad > 0) items.push({ tipo, cantidad });
  });
  if (cantidadNoEntera) {
    await showAppDialog({
      title: "Revisa las cantidades",
      message: "La cantidad de cada producto debe ser un número entero.",
      confirmText: "Entendido",
    });
    return;
  }
  if (!items.length) {
    await showAppDialog({
      title: "Pedido sin productos",
      message:
        "Agrega al menos un tamal o una bebida antes de guardar la comanda.",
      confirmText: "Entendido",
    });
    return;
  }

  creatingPedido = true;
  const btn = document.getElementById("crearPedidoBtn");
  const btnLabel = btn.querySelector("span");
  const originalLabel = btnLabel.textContent;
  btn.disabled = true;
  btnLabel.textContent = editingPedidoId ? "Guardando…" : "Creando…";

  try {
    if (editingPedidoId) {
      await postAndSync("editarPedido", {
        id: editingPedidoId,
        cliente,
        items,
      });
    } else {
      const clientRequestId =
        window.crypto && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
      await postAndSync("crearPedido", { cliente, items, clientRequestId });
    }
    restablecerFormularioPedido();
    document.querySelector('.nav-item[data-view="activos"]').click();
  } catch (err) {
    onError(err);
    btnLabel.textContent = originalLabel;
  } finally {
    creatingPedido = false;
    btn.disabled = false;
  }
}

function abrirEdicionPedido(id) {
  const pedido = STATE.pendientes.find((p) => p.id === id);
  if (!pedido) return;

  editingPedidoId = pedido.id;
  editingOriginalItems = pedido.detalle.map((d) => ({
    tipo: d.tipo,
    cantidad: d.cantidad,
  }));

  document.getElementById("clienteInput").value = pedido.cliente;
  document.getElementById("itemsList").innerHTML = "";
  pedido.detalle.forEach((d) => addItemRow(d.tipo, d.cantidad));

  document.getElementById("crearPedidoBtn").querySelector("span").textContent =
    "Guardar cambios";
  document.getElementById("editBannerCliente").textContent = pedido.cliente;
  document.getElementById("editBanner").hidden = false;

  document.querySelector('.nav-item[data-view="nuevo"]').click();
  refreshFormState();
}

function cancelarEdicion() {
  if (!editingPedidoId) return;
  restablecerFormularioPedido();
  showToast("Edición cancelada. El pedido original no fue modificado.");
}

function restablecerFormularioPedido() {
  editingPedidoId = null;
  editingOriginalItems = null;

  document.getElementById("clienteInput").value = "";
  document.getElementById("itemsList").innerHTML = "";
  document.getElementById("editBannerCliente").textContent = "";
  addItemRow();

  document.getElementById("crearPedidoBtn").querySelector("span").textContent =
    "Crear comanda";
  document.getElementById("editBanner").hidden = true;

  refreshFormState();
}

/* ==========================================================
   PEDIDOS ACTIVOS (LISTADO EDITORIAL DE COMANDAS)
   ========================================================== */

function renderPedidosActivos() {
  const wrap = document.getElementById("pedidosActivosList");
  const query = (document.getElementById("activosSearchInput")?.value || "")
    .trim()
    .toLowerCase();

  const filtrados = STATE.pendientes.filter((p) => {
    if (activosOriginFilter === "cliente" && p.origen !== "cliente")
      return false;
    if (activosOriginFilter === "panel" && p.origen === "cliente") return false;
    if (!query) return true;
    const enCliente = String(p.cliente || "")
      .toLowerCase()
      .includes(query);
    const enTel = String(p.telefono || "")
      .toLowerCase()
      .includes(query);
    const enDetalle = (p.detalle || []).some((d) =>
      String(d.tipo || "")
        .toLowerCase()
        .includes(query),
    );
    return enCliente || enTel || enDetalle;
  });

  if (!STATE.pendientes.length) {
    wrap.innerHTML =
      '<div class="empty-state">No hay comandas pendientes. Crea una desde “Nuevo pedido”.</div>';
    return;
  }

  if (!filtrados.length) {
    wrap.innerHTML =
      '<div class="empty-state">Ningún pedido coincide con el filtro actual.</div>';
    return;
  }

  wrap.innerHTML = filtrados
    .map(
      (p) => `
    <article class="order-row-item ${p.origen === "cliente" ? "order-row--cliente" : ""}">
      <div class="ticket-hero">
        <div class="order-client-cell">
          <span class="ticket-source-badge">${p.origen === "cliente" ? "Web" : "Mostrador"}</span>
          <span class="ticket-cliente">${escapeHtml(p.cliente)}</span>
          ${p.telefono ? `<a class="ticket-phone" href="tel:${String(p.telefono).replace(/[^+\d]/g, "")}">${escapeHtml(p.telefono)}</a>` : ""}
        </div>
        <div class="ticket-total">
          <span class="ticket-total-label">Total</span>
          <strong class="mono price-value">$${Number(p.montoEsperado).toFixed(0)}</strong>
        </div>
      </div>

      <div class="ticket-info">
        <span class="ticket-section-label">Detalle del pedido</span>
        <ul class="ticket-detalle">
          ${p.detalle.map((d) => `<li><span>${escapeHtml(d.tipo)}</span><strong>×${d.cantidad}</strong></li>`).join("")}
        </ul>
      </div>

      <div class="ticket-actions">
        <button type="button" class="ticket-edit-btn" onclick="abrirEdicionPedido('${p.id}')">Editar</button>
        <button type="button" class="ticket-delete-btn" onclick="eliminarPedido('${p.id}')">Cancelar</button>
        <button type="button" class="ticket-complete-btn btn-payment" onclick="abrirModal('${p.id}', '${escapeHtml(p.cliente)}', ${p.montoEsperado})">Cobrar</button>
      </div>
    </article>
  `,
    )
    .join("");
}

async function eliminarPedido(id) {
  const pedido = STATE.pendientes.find((p) => p.id === id);
  const motivo = await solicitarMotivoCancelacion(
    pedido?.cliente || "este pedido",
  );
  if (motivo === null) return;

  try {
    await postAndSync("eliminarPedido", { id, motivo });
    if (editingPedidoId === id) restablecerFormularioPedido();
  } catch (err) {
    onError(err);
  }
}

function solicitarMotivoCancelacion(cliente) {
  const dialog = document.getElementById("cancelOrderDialog");
  const reason = document.getElementById("cancelOrderReason");
  document.getElementById("cancelOrderMessage").textContent =
    `El pedido de ${cliente} se quitará de las comandas y las piezas volverán al inventario.`;
  reason.value = "";
  dialog.showModal();
  return new Promise((resolve) => {
    const form = document.getElementById("cancelOrderForm");
    const back = document.getElementById("cancelOrderBackBtn");
    const onSubmit = (event) => {
      event.preventDefault();
      if (reason.value.trim().length < 3) {
        reason.setCustomValidity("Escribe un motivo de al menos 3 caracteres.");
        reason.reportValidity();
        return;
      }
      dialog.close("confirm");
    };
    const onInput = () => reason.setCustomValidity("");
    const onBack = () => dialog.close("cancel");
    form.addEventListener("submit", onSubmit);
    reason.addEventListener("input", onInput);
    back.addEventListener("click", onBack);
    dialog.addEventListener(
      "close",
      () => {
        form.removeEventListener("submit", onSubmit);
        reason.removeEventListener("input", onInput);
        back.removeEventListener("click", onBack);
        resolve(dialog.returnValue === "confirm" ? reason.value.trim() : null);
      },
      { once: true },
    );
  });
}

/* ==========================================================
   MODAL COBRO
   ========================================================== */

function setupModal() {
  document
    .getElementById("modalCancelBtn")
    .addEventListener("click", cerrarModal);
  document
    .getElementById("modalConfirmBtn")
    .addEventListener("click", confirmarCobro);
}

let modalPedidoId = null;

function abrirModal(id, cliente, montoEsperado) {
  modalPedidoId = id;
  document.getElementById("modalClienteInfo").textContent =
    cliente + " — monto esperado $" + Number(montoEsperado).toFixed(0);
  document.getElementById("montoCobradoInput").value =
    Number(montoEsperado).toFixed(0);
  document.getElementById("modalOverlay").classList.add("open");
}

function cerrarModal() {
  document.getElementById("modalOverlay").classList.remove("open");
  modalPedidoId = null;
}

async function confirmarCobro() {
  const monto = Number(document.getElementById("montoCobradoInput").value || 0);
  const btn = document.getElementById("modalConfirmBtn");
  btn.disabled = true;
  btn.textContent = "Guardando…";
  try {
    await postAndSync("completarPedido", {
      id: modalPedidoId,
      montoCobrado: monto,
    });
    cerrarModal();
  } catch (err) {
    onError(err);
  } finally {
    btn.disabled = false;
    btn.textContent = "Confirmar cobro";
  }
}
