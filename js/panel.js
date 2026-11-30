/* =====================================================================
   Panel del Geovisualizador Urbano de Machala
   Se apoya en el mapa que exporta qgis2web (variable global `map`, capas `layer_*`)
   y en los indicadores de window.GEO (js/datos_panel.js, tablas de indicadores del proyecto).
   Plantilla de diseño del geovisualizador (se aplica sobre la exportación de qgis2web)
   ===================================================================== */
(function () {
  "use strict";
  var G = window.GEO;
  if (!G || typeof map === "undefined") { return; }

  /* ---------------------------------------------------------------- utilidades */
  var NF = {};
  function fmt(v, d) {
    d = d || 0;
    if (!NF[d]) { NF[d] = new Intl.NumberFormat("es-EC", { minimumFractionDigits: d, maximumFractionDigits: d }); }
    return NF[d].format(v);
  }
  function el(html) { var t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; }
  function guardar(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* navegación privada */ } }
  function leer(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  var COLOR = { "Residencial": "var(--c-res)", "Comercial / mixto": "var(--c-com)", "Equipamiento": "var(--c-equ)",
                "Área verde / recreativa": "var(--c-ver)", "Suelo vacante": "var(--c-vac)", "Vías y espacio público": "var(--c-via)" };
  var COLOR_HEX = { "Residencial": "#F0E442", "Comercial / mixto": "#D55E00", "Equipamiento": "#0072B2",
                    "Área verde / recreativa": "#009E73", "Suelo vacante": "#E69F00", "Vías y espacio público": "#bdbdbd" };

  /* capas de qgis2web por fragmento de su nombre interno */
  function capa(fragmento) {
    for (var k in window) {
      if (k.indexOf("layer_") === 0 && k.indexOf(fragmento) > -1 && window[k] instanceof L.Layer) { return window[k]; }
    }
    return null;
  }
  function capasTematicas() {
    var out = [];
    for (var k in window) {
      if (k.indexOf("layer_") === 0 && window[k] instanceof L.Layer && !(window[k] instanceof L.TileLayer)) { out.push(window[k]); }
    }
    return out;
  }
  var EST = L.latLngBounds(G.estudio_bbox), CUE = L.latLngBounds(G.cuenca_bbox);

  /* ---------------------------------------------------------------- pantalla de carga */
  var splash = el('<div id="splash"><div class="caja"><img src="images/logo_utmach.png" alt="">' +
    '<p>Cargando geovisualizador…</p><div class="barra"><i></i></div></div></div>');
  document.body.appendChild(splash);
  var iniciado = false;
  function iniciar() {           // se ejecuta una sola vez: al cargar la página o, como máximo, a los 2,5 s
    if (iniciado) { return; } iniciado = true;
    splash.classList.add("oculto");
    var v = document.querySelector("#contenido .vista.activa");
    if (v) { animarVista(v); }
  }
  window.addEventListener("load", function () { setTimeout(iniciar, 350); });
  setTimeout(iniciar, 2500);

  /* ---------------------------------------------------------------- tema claro / oscuro */
  var temaGuardado = leer("geo-tema");
  var oscuro = temaGuardado ? temaGuardado === "dark" :
    (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  function aplicarTema() {
    document.documentElement.setAttribute("data-theme", oscuro ? "dark" : "light");
    var b = document.getElementById("btn-tema");
    if (b) { b.innerHTML = oscuro ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>'; }
  }

  /* ---------------------------------------------------------------- estructura del panel */
  var T = G.totales;
  var panel = el(
    '<aside id="panel" aria-label="Panel de indicadores">' +
    ' <header>' +
    '  <div class="marca"><img src="images/logo_utmach.png" alt="UTMACH">' +
    '   <div><h1>Geovisualizador Urbano de Machala</h1><p>Zona Sur-Este · Proyecto Integrador de Geomática</p></div></div>' +
    '  <div class="insignias"><span class="insignia vivo">En línea</span><span class="insignia">EPSG:32717</span>' +
    '   <span class="insignia">qgis2web · Leaflet</span>' +
    '   <button id="btn-tema" class="boton-icono" title="Cambiar tema claro/oscuro" aria-label="Cambiar tema"></button></div>' +
    ' </header>' +
    ' <nav class="pestanas" role="tablist">' +
    '  <button class="activa" data-v="resumen">Resumen</button><button data-v="sectores">Sectores</button>' +
    '  <button data-v="ambiente">Riesgo y agua</button><button data-v="metodo">Método</button>' +
    '  <span class="indicador"></span></nav>' +
    ' <div id="contenido"></div>' +
    '</aside>');
  document.body.appendChild(panel);
  var cont = panel.querySelector("#contenido");
  var boton = el('<button id="alternar" title="Mostrar u ocultar el panel"><i class="fas fa-columns"></i><span>Panel</span></button>');
  document.body.appendChild(boton);
  aplicarTema();
  document.getElementById("btn-tema").onclick = function () { oscuro = !oscuro; guardar("geo-tema", oscuro ? "dark" : "light"); aplicarTema(); };

  /* ---------------------------------------------------------------- vista RESUMEN */
  var pctVerde = Math.min(100, T.verde_hab / T.oms * 100);
  var usoBarra = G.uso_total.map(function (u) {
    return '<i style="background:' + COLOR[u.uso] + '" data-w="' + u.pct + '" title="' + u.uso + ': ' + fmt(u.pct, 1) + ' %"></i>';
  }).join("");
  var usoLeyenda = G.uso_total.map(function (u) {
    return '<li><span class="pt" style="background:' + COLOR[u.uso] + '"></span><span>' + u.uso + '</span>' +
      '<span class="pct">' + fmt(u.pct, 1) + ' %</span><span class="ha">' + fmt(u.ha, 2) + ' ha</span></li>';
  }).join("");
  var ESCENAS = [
    { id: "prioridad", txt: "Prioridades", c: "#fc8d59", capas: ["Prioridaddeintervencin", "Equipamientosdesalud", "Hidrograf"] },
    { id: "verde", txt: "Áreas verdes", c: "#009E73", capas: ["Indicadoresporsector", "reasverdes", "Coberturadeparques"] },
    { id: "salud", txt: "Salud", c: "#D55E00", capas: ["Equipamientosdesalud", "Coberturadesalud"] },
    { id: "educacion", txt: "Educación", c: "#0072B2", capas: ["Equipamientosdeeducacin", "Coberturadeeducacin"] },
    { id: "uso", txt: "Uso de suelo", c: "#F0E442", capas: ["Usodesuelo"] },
    { id: "riesgo", txt: "Riesgo < 4,5 m", c: "#4292c6", capas: ["Zonasbajo45", "Curvasdenivel", "Hidrograf"] },
    { id: "cuenca", txt: "Cuenca El Macho", c: "#56B4E9", capas: ["CuencadelesteroElMacho", "Reddedrenaje", "Hidrograf"], bbox: "cuenca" }
  ];
  var chips = ESCENAS.map(function (e) {
    return '<button class="chip" data-e="' + e.id + '"><span class="pt" style="background:' + e.c + '"></span>' + e.txt + '</button>';
  }).join("");
  var vResumen =
    '<section class="vista activa" data-v="resumen">' +
    ' <div class="rejilla" style="--i:0">' +
    '  <div class="kpi"><div class="eti"><i class="fas fa-th"></i>Superficie</div>' +
    '   <div class="val"><span data-n="' + T.area_ha + '" data-d="2">0</span><small>ha</small></div><div class="nota">5 sectores barriales</div></div>' +
    '  <div class="kpi"><div class="eti"><i class="fas fa-users"></i>Población 2022</div>' +
    '   <div class="val"><span data-n="' + T.poblacion + '" data-d="0">0</span><small>hab</small></div><div class="nota">' + fmt(T.densidad, 0) + ' hab/ha</div></div>' +
    '  <div class="kpi alerta"><div class="eti"><i class="fas fa-tree"></i>Verde por habitante</div>' +
    '   <div class="val"><span data-n="' + T.verde_hab + '" data-d="2">0</span><small>m²</small></div>' +
    '   <div class="medidor rojo"><i data-w="' + pctVerde + '"></i></div><div class="nota">' + fmt(pctVerde, 1) + ' % del estándar OMS (9 m²)</div></div>' +
    '  <div class="kpi"><div class="eti"><i class="fas fa-tint"></i>Bajo 4,5 msnm</div>' +
    '   <div class="val"><span data-n="' + T.pct_riesgo + '" data-d="1">0</span><small>%</small></div>' +
    '   <div class="medidor azul"><i data-w="' + T.pct_riesgo + '"></i></div><div class="nota">' + fmt(T.pob_expuesta, 0) + ' habitantes expuestos</div></div>' +
    ' </div>' +
    ' <div class="tarjeta" style="--i:1"><h2>Uso de suelo</h2><p class="sub">Superficie de los 5 sectores por categoría ($area)</p>' +
    '  <div class="apilada">' + usoBarra + '</div><ul class="leyenda">' + usoLeyenda + '</ul></div>' +
    ' <div class="tarjeta" style="--i:2"><h2>Escenas del mapa</h2><p class="sub">Encienda un tema con un clic: el mapa cambia sus capas</p>' +
    '  <div class="chips">' + chips + '</div></div>' +
    ' <div class="tarjeta" style="--i:3"><h2>Hallazgos clave</h2><p class="sub">Conclusiones de ingeniería del análisis</p><ul class="hallazgos">' +
    '  <li><span class="ico rojo"><i class="fas fa-tree"></i></span><span>Déficit de <b>' + fmt(T.deficit_ha, 2) + ' ha</b> de área verde: ' +
    '   <b>' + fmt(T.verde_hab, 2) + ' m²/hab</b> frente a 9 m²/hab de la OMS. Ningún sector cumple.</span></li>' +
    '  <li><span class="ico rojo"><i class="fas fa-hospital"></i></span><span><b>' + G.peor_salud.nombre + '</b> no tiene centro de salud a ≤ 1 km ' +
    '   (distancia media <b>' + fmt(G.peor_salud.dist, 0) + ' m</b>).</span></li>' +
    '  <li><span class="ico"><i class="fas fa-tint"></i></span><span>El riesgo por cota es bajo (<b>' + fmt(T.pct_riesgo, 1) + ' %</b>); ' +
    '   en el norte el riesgo es <b>ribereño</b>: desbordes del estero El Macho.</span></li>' +
    '  <li><span class="ico"><i class="fas fa-school"></i></span><span>Cobertura educativa completa: <b>100 %</b> de la población a ≤ 500 m de una escuela.</span></li>' +
    ' </ul></div>' +
    '</section>';

  /* ---------------------------------------------------------------- vista SECTORES */
  var botonesSec = G.sectores.map(function (s, i) {
    return '<button data-s="' + i + '">' + s.nombre + '<small>' + fmt(s.area_ha, 1) + ' ha · ' + fmt(s.poblacion, 0) + ' hab</small></button>';
  }).join("");
  function barrasComparadas(campo, max, dec, unidad, umbral) {
    return G.sectores.map(function (s, i) {
      var w = Math.min(100, s[campo] / max * 100);
      return '<div class="fila-barra" data-s="' + i + '"><span>' + s.nombre + '</span><span class="riel"><i data-w="' + w + '"></i>' +
        (umbral ? '<span class="umbral" style="left:' + Math.min(99, umbral / max * 100) + '%"></span>' : '') +
        '</span><span class="num">' + fmt(s[campo], dec) + unidad + '</span></div>';
    }).join("");
  }
  var maxPob = Math.max.apply(null, G.sectores.map(function (s) { return s.poblacion; }));
  var maxSal = Math.max(1100, Math.max.apply(null, G.sectores.map(function (s) { return s.dist_salud; })) * 1.1);
  var vSectores =
    '<section class="vista" data-v="sectores">' +
    ' <div class="selector" style="--i:0">' + botonesSec + '</div>' +
    ' <div class="tarjeta" id="ficha" style="--i:1"></div>' +
    ' <div class="tarjeta" style="--i:2"><h2>Población por sector</h2><p class="sub">WorldPop 2022 distribuido por área</p>' +
    '  <div class="barras">' + barrasComparadas("poblacion", maxPob, 0, "") + '</div></div>' +
    ' <div class="tarjeta" style="--i:3"><h2>Distancia media a un centro de salud</h2><p class="sub">Desde cada manzana al hospital o centro más cercano</p>' +
    '  <div class="barras">' + barrasComparadas("dist_salud", maxSal, 0, " m", 1000) + '</div>' +
    '  <div class="pie-nota"><span class="linea"></span>Umbral de 1 000 m (primer nivel de atención)</div></div>' +
    '</section>';

  /* ---------------------------------------------------------------- vista RIESGO Y AGUA */
  var maxRies = Math.max(5, Math.max.apply(null, G.sectores.map(function (s) { return s.pct_riesgo; })) * 1.2);
  var morfo = G.cuenca.map(function (c) { return '<tr><td>' + c.p + '</td><td>' + fmt(c.v, c.d) + ' ' + c.u + '</td></tr>'; }).join("");
  var M = G.matriz, maxM = Math.max.apply(null, [].concat.apply([], M.m));
  var matriz = '<table class="matriz"><tr><th></th>' + M.cortas.map(function (c) { return '<th>' + c + '</th>'; }).join("") + '</tr>' +
    M.m.map(function (fila, i) {
      return '<tr><th>' + M.cortas[i] + '</th>' + fila.map(function (v, j) {
        var a = v / maxM, bg = i === j ? "rgba(18,161,80," + (0.15 + a * 0.75) + ")" : (v ? "rgba(229,72,77," + (0.12 + a * 0.6) + ")" : "transparent");
        return '<td style="background:' + bg + '">' + v + '</td>';
      }).join("") + '</tr>';
    }).join("") + '</table>';
  var vAmbiente =
    '<section class="vista" data-v="ambiente">' +
    ' <div class="tarjeta" style="--i:0"><h2>Superficie bajo 4,5 msnm</h2><p class="sub">MDT aproximado (Copernicus GLO-30 filtrado)</p>' +
    '  <div class="barras">' + barrasComparadas("pct_riesgo", maxRies, 1, " %") + '</div>' +
    '  <div class="pie-nota">Cotas medias de los sectores: ' + G.sectores.map(function (s) { return fmt(s.cota_media, 1); }).join(" · ") + ' msnm</div></div>' +
    ' <div class="tarjeta" style="--i:1"><h2>Cuenca del estero El Macho</h2><p class="sub">Parámetros morfométricos (GRASS r.watershed, D8)</p>' +
    '  <table class="tabla">' + morfo + '</table></div>' +
    ' <div class="tarjeta" style="--i:2"><h2>Clasificación supervisada Sentinel-2</h2><p class="sub">Máxima Verosimilitud · ' + T.puntos + ' puntos de control</p>' +
    '  <div class="anillo" id="anillo-kappa"><span>' + fmt(T.kappa, 2) + '<small>Kappa</small></span></div>' +
    '  <div class="mini"><div><b>' + fmt(T.exactitud, 1) + ' %</b><span>Exactitud global</span></div>' +
    '   <div><b>' + fmt(T.kappa, 2) + '</b><span>Índice Kappa</span></div><div><b>' + T.puntos + '</b><span>Puntos verificados</span></div></div>' +
    '  ' + matriz + '<div class="pie-nota">Filas: clase del mapa · Columnas: clase verificada en imagen de alta resolución</div></div>' +
    '</section>';

  /* ---------------------------------------------------------------- vista MÉTODO */
  var vMetodo =
    '<section class="vista" data-v="metodo">' +
    ' <div class="tarjeta" style="--i:0"><h2>Flujo de trabajo</h2><p class="sub">Procesado en QGIS 3.40 LTR · cada número sale de una capa o tabla del proyecto</p><ol class="flujo">' +
    '  <li><span class="n">1</span><b>Datos abiertos</b>OpenStreetMap, Copernicus DEM GLO-30, Sentinel-2 L2A (15-abr-2024) y WorldPop 2022.</li>' +
    '  <li><span class="n">2</span><b>Geodatabase</b>Un GeoPackage en EPSG:32717 con metadatos, Comprobador de topología y estilos accesibles.</li>' +
    '  <li><span class="n">3</span><b>Análisis espacial</b>Herramientas de Processing y GRASS: uso de suelo, clasificación supervisada, MDT y curvas, riesgo &lt; 4,5 msnm, cuenca (r.watershed), áreas verdes vs OMS, accesibilidad (buffers) y red vial.</li>' +
    '  <li><span class="n">4</span><b>Cartografía</b>11 composiciones de impresión A3 con paleta Okabe-Ito probada en escala de grises y daltonismo.</li>' +
    '  <li><span class="n">5</span><b>Geovisualizador</b>Exportado con qgis2web (Leaflet) y publicado en GitHub Pages.</li>' +
    ' </ol></div>' +
    ' <div class="tarjeta creditos" style="--i:1"><h2>Créditos</h2><p class="sub">Universidad Técnica de Machala · Facultad de Ingeniería Civil</p>' +
    '  <b>Autores:</b> Gudiño Vernaza Mayer Ezequiel · Pineda Gallegos Luis Fernando<br><b>Docente:</b> Dr. Carlos E. Sánchez-Mendieta<br>' +
    '  <b>Asignatura:</b> Geomática · Proyecto Integrador de Saberes<br><b>Datos:</b> © OpenStreetMap contributors (ODbL); Copernicus (ESA); ' +
    '  WorldPop (CC BY 4.0); Esri World Imagery.<br><b>Actualizado:</b> ' + G.fecha + '</div>' +
    '</section>';

  /* ---------------------------------------------------------------- panel derecho: CAPAS (árbol de qgis2web) */
  var capasPanel = el(
    '<aside id="capas-panel" aria-label="Capas del mapa">' +
    ' <header><div class="tit"><h2>Capas del mapa</h2><p class="sub">Active capas y consulte su leyenda</p></div>' +
    '  <span class="contador-capas" id="contador-capas"></span>' +
    '  <button class="boton-icono" id="cerrar-capas" title="Ocultar el panel de capas" aria-label="Ocultar el panel de capas"><i class="fas fa-times"></i></button></header>' +
    ' <div class="capas-herr"><div class="buscador"><i class="fas fa-search"></i><input type="search" id="filtro-capas" placeholder="Buscar capa…" ' +
    '   aria-label="Buscar capa" autocomplete="off"><button type="button" id="limpiar-filtro" aria-label="Limpiar búsqueda">' +
    '   <i class="fas fa-times" style="position:static"></i></button></div>' +
    '  <div class="acciones"><button data-a="abrir" title="Expandir todos los grupos"><i class="fas fa-expand-arrows-alt"></i>Expandir</button>' +
    '   <button data-a="cerrar" title="Contraer todos los grupos"><i class="fas fa-compress"></i>Contraer</button>' +
    '   <button data-a="apagar" title="Apagar todas las capas (se conservan los sectores)"><i class="fas fa-eye-slash"></i>Apagar</button></div></div>' +
    ' <div class="capas-cuerpo"><div id="arbol-capas"></div><div class="sin-resultados" id="sin-resultados">Ninguna capa coincide con la búsqueda</div></div>' +
    ' <footer><span class="pie-titulo">Mapa base</span><div class="segmentado" id="mapas-base"></div></footer>' +
    '</aside>');
  document.body.appendChild(capasPanel);
  var botonCapas = el('<button id="btn-capas" title="Mostrar u ocultar el panel de capas"><i class="fas fa-clone"></i><span>Capas</span></button>');
  document.body.appendChild(botonCapas);

  cont.innerHTML = vResumen + vSectores + vAmbiente + vMetodo;

  var arbol = capasPanel.querySelector("#arbol-capas"), ctrl = document.querySelector(".leaflet-control-layers");
  if (ctrl) {
    ctrl.classList.add("en-panel", "leaflet-control-layers-expanded");
    arbol.appendChild(ctrl);           // el control conserva sus eventos al cambiar de contenedor
  }
  function nodosGrupo() { return arbol.querySelectorAll(".leaflet-layerstree-children-nopad > .leaflet-layerstree-node"); }
  function grupoAbierto(n) { var h = n.querySelector(":scope > .leaflet-layerstree-children"); return h && !h.classList.contains("leaflet-layerstree-hide"); }
  function alternarGrupo(n, abrir) {
    if (grupoAbierto(n) === abrir) { return; }
    var t = n.querySelector(":scope > .leaflet-layerstree-header " + (abrir ? ".leaflet-layerstree-closed" : ".leaflet-layerstree-opened"));
    if (t) { t.click(); }
  }
  var filtro = capasPanel.querySelector("#filtro-capas"), caja = filtro.parentNode;
  function sinTildes(s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function aplicarFiltro() {
    var q = sinTildes(filtro.value.trim()), visibles = 0;
    caja.classList.toggle("con-texto", q.length > 0);
    nodosGrupo().forEach(function (g) {
      var nombreG = sinTildes(g.querySelector(":scope > .leaflet-layerstree-header").textContent), hay = 0;
      g.querySelectorAll(":scope > .leaflet-layerstree-children > .leaflet-layerstree-node").forEach(function (c) {
        var ok = !q || nombreG.indexOf(q) > -1 || sinTildes(c.textContent).indexOf(q) > -1;
        c.classList.toggle("oculto-filtro", !ok); if (ok && !c.querySelector('input[type="radio"]')) { hay++; }
      });
      g.classList.toggle("oculto-filtro", hay === 0);
      if (q && hay) { alternarGrupo(g, true); }
      visibles += hay;
    });
    capasPanel.querySelector("#sin-resultados").classList.toggle("ver", visibles === 0);
    var act = arbol.querySelectorAll('.leaflet-layerstree-node .leaflet-layerstree-node input[type="checkbox"]:checked').length;
    capasPanel.querySelector("#contador-capas").textContent = act + " activas";
  }
  filtro.addEventListener("input", aplicarFiltro);
  capasPanel.querySelector("#limpiar-filtro").onclick = function () { filtro.value = ""; aplicarFiltro(); filtro.focus(); };
  capasPanel.querySelectorAll(".acciones button").forEach(function (b) {
    b.onclick = function () {
      var a = b.getAttribute("data-a");
      if (a === "apagar") {
        capasTematicas().forEach(function (l) { if (l !== capa("Sectoresbarriales") && map.hasLayer(l)) { map.removeLayer(l); } });
        panel.querySelectorAll(".chip").forEach(function (c) { c.classList.remove("activa"); });
      } else { nodosGrupo().forEach(function (g) { alternarGrupo(g, a === "abrir"); }); }
      setTimeout(aplicarFiltro, 30);
    };
  });
  /* mapas base: botones segmentados que accionan los radios ocultos del árbol */
  var BASES = [{ f: "Imagen", t: "Satélite", i: "globe" }, { f: "OpenStreetMap", t: "Calles", i: "road" },
               { f: "gris", t: "Gris", i: "square" }];
  var seg = capasPanel.querySelector("#mapas-base");
  seg.innerHTML = BASES.map(function (b, k) { return '<button data-k="' + k + '"><i class="fas fa-' + b.i + '"></i>' + b.t + '</button>'; }).join("");
  function radioBase(k) {
    var r = null;
    arbol.querySelectorAll('input[type="radio"]').forEach(function (x) {
      if (x.closest(".leaflet-layerstree-node").textContent.indexOf(BASES[k].f) > -1) { r = x; } });
    return r;
  }
  function marcarBase() { seg.querySelectorAll("button").forEach(function (b, k) { var r = radioBase(k); b.classList.toggle("activa", !!(r && r.checked)); }); }
  seg.querySelectorAll("button").forEach(function (b, k) { b.onclick = function () { var r = radioBase(k); if (r && !r.checked) { r.click(); } setTimeout(marcarBase, 30); }; });
  /* el árbol se redibuja al cambiar capas: se reaplican filtro, contador y mapa base */
  map.on("layeradd layerremove", function () { setTimeout(function () { aplicarFiltro(); marcarBase(); }, 0); });
  aplicarFiltro(); marcarBase();
  function alternarCapas(cerrar) {
    document.body.classList.toggle("capas-cerrado", cerrar);
    botonCapas.classList.toggle("activo", !cerrar);
    setTimeout(function () { map.invalidateSize(); }, 470);
  }
  botonCapas.onclick = function () { alternarCapas(!document.body.classList.contains("capas-cerrado")); };
  capasPanel.querySelector("#cerrar-capas").onclick = function () { alternarCapas(true); };
  /* abierto por defecto solo en pantallas anchas; en las demás se abre con el botón "Capas" */
  alternarCapas(window.innerWidth < 1440 || window.matchMedia("(orientation: portrait)").matches && window.innerWidth <= 1100);

  /* ---------------------------------------------------------------- animaciones */
  function contar(nodo) {
    var fin = parseFloat(nodo.getAttribute("data-n")), d = parseInt(nodo.getAttribute("data-d") || "0", 10), t0 = null;
    function paso(t) {
      if (!t0) { t0 = t; }
      var p = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - p, 3);
      nodo.textContent = fmt(fin * e, d);
      if (p < 1) { requestAnimationFrame(paso); }
    }
    requestAnimationFrame(paso);
  }
  function animarVista(v) {
    v.querySelectorAll("[data-w]").forEach(function (b) { b.style.width = "0"; });
    requestAnimationFrame(function () {
      setTimeout(function () {
        v.querySelectorAll("[data-w]").forEach(function (b) { b.style.width = b.getAttribute("data-w") + "%"; });
        v.querySelectorAll("[data-n]").forEach(contar);
        var a = v.querySelector("#anillo-kappa");
        if (a) { a.style.setProperty("--v", 0); setTimeout(function () { a.style.setProperty("--v", T.kappa * 100); }, 60); }
      }, 120);
    });
  }

  /* ---------------------------------------------------------------- pestañas */
  var nav = panel.querySelector("nav"), ind = nav.querySelector(".indicador");
  function moverIndicador(b) { ind.style.left = b.offsetLeft + "px"; ind.style.width = b.offsetWidth + "px"; }
  nav.querySelectorAll("button").forEach(function (b) {
    b.onclick = function () {
      nav.querySelectorAll("button").forEach(function (x) { x.classList.toggle("activa", x === b); });
      cont.querySelectorAll(".vista").forEach(function (v) {
        var on = v.getAttribute("data-v") === b.getAttribute("data-v");
        v.classList.toggle("activa", on);
        if (on) { animarVista(v); }
      });
      moverIndicador(b); cont.scrollTop = 0;
      b.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    };
  });
  setTimeout(function () { moverIndicador(nav.querySelector(".activa")); }, 60);

  /* ---------------------------------------------------------------- escenas */
  var sectores = capa("Sectoresbarriales");
  function escena(id) {
    var e = ESCENAS.filter(function (x) { return x.id === id; })[0];
    capasTematicas().forEach(function (l) { if (l !== sectores && map.hasLayer(l)) { map.removeLayer(l); } });
    e.capas.forEach(function (f) { var l = capa(f); if (l && !map.hasLayer(l)) { map.addLayer(l); } });
    if (sectores && !map.hasLayer(sectores)) { map.addLayer(sectores); }
    panel.querySelectorAll(".chip").forEach(function (c) { c.classList.toggle("activa", c.getAttribute("data-e") === id); });
    map.flyToBounds(e.bbox === "cuenca" ? CUE : EST, { padding: [30, 30], duration: 1.1 });
  }
  panel.querySelectorAll(".chip").forEach(function (c) { c.onclick = function () { escena(c.getAttribute("data-e")); }; });

  /* ---------------------------------------------------------------- ficha de sector */
  var resalte = null;
  function estado(ok, txtOk, txtMal) {
    return '<span class="estado ' + (ok ? "ok" : "mal") + '"><i class="fas fa-' + (ok ? "check" : "exclamation") + '"></i>' + (ok ? txtOk : txtMal) + '</span>';
  }
  function elegirSector(i, volar) {
    var s = G.sectores[i], acum = 0, gr = [];
    s.uso.forEach(function (u) { gr.push(COLOR_HEX[u.uso] + " " + acum + "% " + (acum + u.pct) + "%"); acum += u.pct; });
    var dom = s.uso.slice().sort(function (a, b) { return b.pct - a.pct; })[0];
    var ficha = panel.querySelector("#ficha");
    ficha.innerHTML =
      '<div class="ficha-cab"><div><h2>' + s.nombre + '</h2><p class="sub">' + fmt(s.area_ha, 2) + ' ha · ' + fmt(s.mz, 0) +
      ' manzanas · ' + fmt(s.densidad, 0) + ' hab/ha</p>' + estado(s.verde_hab >= 9, "Cumple OMS", "No cumple OMS en áreas verdes") +
      '<div style="height:6px"></div>' + (s.pct_salud1000 >= 99 ? estado(true, "Salud a ≤ 1 km: 100 %") :
        s.pct_salud1000 > 0 ? '<span class="estado aviso"><i class="fas fa-adjust"></i>Salud a ≤ 1 km: ' + fmt(s.pct_salud1000, 0) + ' %</span>' :
        estado(false, "", "Sin centro de salud a ≤ 1 km")) + '</div>' +
      '<div class="donut" style="background:conic-gradient(' + gr.join(",") + ')"><span>' + fmt(dom.pct, 0) + ' %<small>' + dom.uso + '</small></span></div></div>' +
      '<div class="mini"><div><b>' + fmt(s.poblacion, 0) + '</b><span>habitantes</span></div>' +
      '<div><b>' + fmt(s.verde_hab, 2) + '</b><span>m² verde/hab</span></div><div><b>' + fmt(s.cota_media, 1) + '</b><span>cota media (m)</span></div></div>' +
      '<div class="barras">' +
      '<div class="fila-barra"><span>Escuela ≤ 500 m</span><span class="riel"><i data-w="' + s.pct_escuela500 + '"></i></span><span class="num">' + fmt(s.pct_escuela500, 0) + ' %</span></div>' +
      '<div class="fila-barra"><span>Salud ≤ 1 km</span><span class="riel"><i data-w="' + s.pct_salud1000 + '"></i></span><span class="num">' + fmt(s.pct_salud1000, 0) + ' %</span></div>' +
      '<div class="fila-barra"><span>Área verde vs OMS</span><span class="riel"><i data-w="' + Math.min(100, s.verde_hab / 9 * 100) + '"></i></span><span class="num">' + fmt(s.verde_hab / 9 * 100, 0) + ' %</span></div>' +
      '<div class="fila-barra"><span>Bajo 4,5 msnm</span><span class="riel"><i data-w="' + s.pct_riesgo + '"></i></span><span class="num">' + fmt(s.pct_riesgo, 1) + ' %</span></div>' +
      '</div><ul class="leyenda">' + s.uso.filter(function (u) { return u.pct > 0; }).map(function (u) {
        return '<li><span class="pt" style="background:' + COLOR[u.uso] + '"></span><span>' + u.uso + '</span><span class="pct">' + fmt(u.pct, 1) + ' %</span><span class="ha"></span></li>';
      }).join("") + '</ul>' +
      '<div class="pie-nota">Densidad vial ' + fmt(s.densidad_vial, 1) + ' km/km² · ' + fmt(s.inter_ha, 2) + ' intersecciones/ha · ' +
      fmt(s.mz_prioridad, 0) + ' manzanas con prioridad media/alta</div>';
    panel.querySelectorAll(".selector button").forEach(function (b) {
      var on = +b.getAttribute("data-s") === i; b.classList.toggle("activa", on);
      if (on) {   // en celular el selector es una fila deslizable: se centra el sector elegido
        var sel = b.parentNode; sel.scrollTo({ left: b.offsetLeft - (sel.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
      }
    });
    panel.querySelectorAll(".fila-barra[data-s]").forEach(function (b) { b.classList.toggle("sel", +b.getAttribute("data-s") === i); });
    requestAnimationFrame(function () { setTimeout(function () {
      ficha.querySelectorAll("[data-w]").forEach(function (b) { b.style.width = b.getAttribute("data-w") + "%"; }); }, 60); });
    if (resalte) { map.removeLayer(resalte); }
    resalte = L.geoJSON(s.geom, { interactive: false, style: { color: "#0070f3", weight: 4, fill: true, fillOpacity: 0.06, className: "resalte" } }).addTo(map);
    if (volar !== false) { map.flyToBounds(s.bbox, { padding: [60, 60], duration: 1.2, maxZoom: 17 }); }
  }
  panel.querySelectorAll(".selector button, .fila-barra[data-s]").forEach(function (b) {
    b.style.cursor = "pointer";
    b.onclick = function () { elegirSector(+b.getAttribute("data-s")); };
  });
  elegirSector(G.sectores.reduce(function (m, s, i, a) { return s.dist_salud > a[m].dist_salud ? i : m; }, 0), false);

  /* ---------------------------------------------------------------- abrir / cerrar panel */
  function alternar(cerrar) {
    document.body.classList.toggle("panel-cerrado", cerrar);
    boton.querySelector("span").textContent = cerrar ? "Ver indicadores" : "Ocultar panel";
    setTimeout(function () { map.invalidateSize(); }, 470);
  }
  boton.onclick = function () { alternar(!document.body.classList.contains("panel-cerrado")); };
  alternar(window.innerWidth <= 768);
  /* el mapa se encuadra de nuevo en el área de estudio una vez que el panel ocupa su espacio */
  map.options.zoomSnap = 0.25;
  setTimeout(function () { map.invalidateSize(); map.fitBounds(EST, { padding: [16, 16] }); }, 520);
  /* pestañas: se oculta el degradado cuando se llega al final del desplazamiento horizontal */
  function bordePestanas() { nav.classList.toggle("al-final", nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 2); }
  nav.addEventListener("scroll", bordePestanas); window.addEventListener("resize", function () { bordePestanas(); moverIndicador(nav.querySelector(".activa")); });
  bordePestanas();
})();
