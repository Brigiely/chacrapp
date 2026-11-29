import { useMemo, useState } from "react"
import Plot from "./Plot"
import {
  NOMBRE_PRODUCTO,
  PRODUCTOS,
  soles,
  titulo,
  usePrecios,
  type Semanal,
} from "./datos"
import type { Registro } from "./datos"

// ---------------------------------------------------------------------------
// Precios: ¿cuándo conviene vender y cómo evoluciona? Un solo filtro de producto
// y departamento gobierna toda la pantalla. Datos reales (public/data/*.json) + Plotly.
// ---------------------------------------------------------------------------

const TODOS = "TODOS"
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"]
// Cada producto conserva el mismo color en toda la app (también en Inicio).
const COLOR: Record<string, string> = {
  PAPA: "#2E7D32",
  CEBOLLA: "#F59E0B",
  ARROZ: "#7C5CBF",
  CHOCLO: "#3B82F6",
}
const TIPOGRAFIA = { family: "Inter, system-ui, sans-serif", size: 11, color: "#6B7280" }

type PuntoMensual = { mes: string; precio: number }
type PuntoSemanal = { fecha: string; chacra: number | null; mayorista: number | null; minorista: number | null }
type CeldaEstacional = { precio: number; indice: number } | null
type FilaTabla = Semanal & { variacion: number | null; parte: number | null }

const media = (valores: number[]) => valores.reduce((a, b) => a + b, 0) / valores.length

const promedioNoNulo = (valores: (number | null)[]) => {
  const utiles = valores.filter((v): v is number => v != null)
  return utiles.length ? media(utiles) : null
}

function fechaCorta(iso: string) {
  const [anio, mes, dia] = iso.split("-")
  return `${Number(dia)} ${MESES[Number(mes) - 1].toLowerCase()} ${anio}`
}

// Promedio simple de los departamentos con dato de chacra, mes a mes.
function serieMensual(mensual: Registro[], producto: string, depto: string): PuntoMensual[] {
  const porMes = new Map<string, number[]>()
  for (const r of mensual) {
    if (r.producto !== producto || r.chacra == null) continue
    if (depto !== TODOS && r.departamento !== depto) continue
    const lista = porMes.get(r.mes) ?? []
    lista.push(r.chacra)
    porMes.set(r.mes, lista)
  }
  return [...porMes.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, valores]) => ({ mes, precio: media(valores) }))
}

// Para cada mes del año (Ene..Dic): promedio de todos los años y su índice (100 = promedio del año).
function estacionalidad(serie: PuntoMensual[]): CeldaEstacional[] {
  const porMes: number[][] = Array.from({ length: 12 }, () => [])
  for (const p of serie) porMes[Number(p.mes.slice(5, 7)) - 1].push(p.precio)
  const medias = porMes.map((v) => (v.length ? media(v) : null))
  const validas = medias.filter((m): m is number => m != null)
  const base = validas.length ? media(validas) : null
  return medias.map((m) => (m != null && base ? { precio: m, indice: (m / base) * 100 } : null))
}

// Promedio semanal de los departamentos incluidos en `filas`.
function serieSemanal(filas: Semanal[]): PuntoSemanal[] {
  const porFecha = new Map<string, Semanal[]>()
  for (const r of filas) {
    const lista = porFecha.get(r.fecha) ?? []
    lista.push(r)
    porFecha.set(r.fecha, lista)
  }
  return [...porFecha.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fecha, lista]) => ({
      fecha,
      chacra: promedioNoNulo(lista.map((r) => r.chacra)),
      mayorista: promedioNoNulo(lista.map((r) => r.mayorista)),
      minorista: promedioNoNulo(lista.map((r) => r.minorista)),
    }))
}

// Último dato de cada departamento para un producto, con variación semanal y parte del agricultor.
function ultimosPrecios(semanal: Semanal[]): FilaTabla[] {
  const grupos = new Map<string, Semanal[]>()
  for (const r of semanal) {
    const lista = grupos.get(r.departamento) ?? []
    lista.push(r)
    grupos.set(r.departamento, lista)
  }
  const filas: FilaTabla[] = []
  for (const lista of grupos.values()) {
    lista.sort((a, b) => a.fecha.localeCompare(b.fecha))
    const ultimo = lista[lista.length - 1]
    const previo = lista.length > 1 ? lista[lista.length - 2] : null
    const variacion =
      ultimo.chacra != null && previo?.chacra != null && previo.chacra > 0
        ? (ultimo.chacra / previo.chacra - 1) * 100
        : null
    const parte =
      ultimo.chacra != null && ultimo.minorista != null && ultimo.minorista > 0
        ? (ultimo.chacra / ultimo.minorista) * 100
        : null
    filas.push({ ...ultimo, variacion, parte })
  }
  // Primero los que tienen precio de chacra, de mayor a menor.
  return filas.sort((a, b) => (b.chacra ?? -1) - (a.chacra ?? -1) || a.departamento.localeCompare(b.departamento))
}

function Panel({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <section className={`panel ${className}`}>{children}</section>
}

function Encabezado({
  titulo: texto,
  subtitulo,
  accion,
}: {
  titulo: string
  subtitulo?: string
  accion?: React.ReactNode
}) {
  return (
    <div className="panel-heading">
      <div>
        <h2>{texto}</h2>
        {subtitulo && <p>{subtitulo}</p>}
      </div>
      {accion}
    </div>
  )
}

export default function PaginaPrecios({ productoInicial = "PAPA" }: { productoInicial?: string }) {
  const { datos, error } = usePrecios()
  const [producto, setProducto] = useState(productoInicial)
  const [depto, setDepto] = useState(TODOS)
  const [comparar, setComparar] = useState<string[]>([])
  const [consulta, setConsulta] = useState("")

  const departamentos = useMemo(
    () => (datos ? [...new Set(datos.mensual.map((r) => r.departamento))].sort() : []),
    [datos],
  )

  // Series mensuales de chacra (desde 2020) de todos los productos, según el departamento elegido.
  const mensuales = useMemo(() => {
    const salida: Record<string, PuntoMensual[]> = {}
    if (datos) for (const p of PRODUCTOS) salida[p] = serieMensual(datos.mensual, p, depto)
    return salida
  }, [datos, depto])

  // Evolución semanal del producto elegido: chacra, mayorista y minorista.
  const semanal = useMemo(() => {
    if (!datos) return []
    const delProducto = datos.semanal.filter(
      (r) => r.producto === producto && (depto === TODOS || r.departamento === depto),
    )
    const completas = delProducto.filter((r) => r.chacra != null && r.mayorista != null && r.minorista != null)
    return serieSemanal(completas.length ? completas : delProducto)
  }, [datos, producto, depto])

  // Primer mes cuyo precio de chacra no viene del Excel histórico (para marcar el cambio de fuente).
  const primerMesOtraFuente = useMemo(() => {
    if (!datos) return null
    const meses = datos.mensual
      .filter((r) => r.fuente_chacra && r.fuente_chacra !== "excel")
      .map((r) => r.mes)
      .sort()
    return meses[0] ?? null
  }, [datos])

  const tabla = useMemo(
    () => (datos ? ultimosPrecios(datos.semanal.filter((r) => r.producto === producto)) : []),
    [datos, producto],
  )
  const filasVisibles = tabla.filter((f) => f.departamento.toLowerCase().includes(consulta.trim().toLowerCase()))

  if (error) return <p>No se pudieron cargar los datos. Revisa que existan los archivos de public/data.</p>
  if (!datos) return <p>Cargando precios…</p>

  const color = COLOR[producto] ?? "#2E7D32"
  const nombreProducto = NOMBRE_PRODUCTO[producto] ?? titulo(producto)
  const alcance = depto === TODOS ? "promedio de los departamentos" : titulo(depto)

  // --- Evolución semanal (tres niveles de precio, un solo color: el del producto) ---
  const niveles = [
    { clave: "chacra", nombre: "Chacra", dash: "solid", ancho: 3 },
    { clave: "mayorista", nombre: "Mayorista", dash: "dash", ancho: 2.2 },
    { clave: "minorista", nombre: "Minorista", dash: "dot", ancho: 2.2 },
  ] as const
  const lineasSemanales = niveles
    .filter((n) => semanal.some((p) => p[n.clave] != null))
    .map((n) => {
      const puntos = semanal.filter((p) => p[n.clave] != null)
      return {
        type: "scatter",
        mode: "lines",
        name: n.nombre,
        x: puntos.map((p) => p.fecha),
        y: puntos.map((p) => p[n.clave]),
        line: { color, width: n.ancho, dash: n.dash },
        hovertemplate: `S/ %{y:.2f}<extra>${n.nombre}</extra>`,
      }
    })

  // --- Estacionalidad (mapa de calor, los cuatro productos) ---
  const celdas = PRODUCTOS.map((p) => estacionalidad(mensuales[p] ?? []))
  const mapaCalor = {
    type: "heatmap",
    x: MESES,
    y: PRODUCTOS.map((p) => NOMBRE_PRODUCTO[p]),
    z: celdas.map((fila) => fila.map((c) => (c ? c.indice : null))),
    customdata: celdas.map((fila) => fila.map((c) => (c ? c.precio : null))),
    text: celdas.map((fila) => fila.map((c) => (c ? String(Math.round(c.indice)) : ""))),
    texttemplate: "%{text}",
    zmin: 70,
    zmax: 130,
    colorscale: [
      [0, "#EEF5E8"],
      [0.25, "#C9E0BC"],
      [0.5, "#8FBF7F"],
      [0.75, "#4E9A4E"],
      [1, "#1F6B2E"],
    ],
    showscale: false,
    xgap: 3,
    ygap: 3,
    hovertemplate:
      "%{y} · %{x}<br>Índice %{z:.0f} (100 = promedio del año)<br>S/ %{customdata:.2f} por kg<extra></extra>",
  }

  // --- Comparar productos (chacra mensual desde 2020): el producto elegido siempre aparece ---
  const enGrafico = [producto, ...comparar.filter((p) => p !== producto)]
  const lineasMensuales = enGrafico.map((p) => ({
    type: "scatter",
    mode: "lines",
    name: NOMBRE_PRODUCTO[p],
    x: (mensuales[p] ?? []).map((s) => `${s.mes}-01`),
    y: (mensuales[p] ?? []).map((s) => s.precio),
    line: { color: COLOR[p], width: p === producto ? 3 : 2 },
    hovertemplate: `S/ %{y:.2f}<extra>${NOMBRE_PRODUCTO[p]}</extra>`,
  }))
  const marcaFuente = primerMesOtraFuente ? `${primerMesOtraFuente}-01` : null
  const maxY = Math.max(1, ...lineasMensuales.flatMap((l) => l.y))
  const fechas = lineasMensuales.flatMap((l) => l.x).sort()
  const rangoX = fechas.length ? [fechas[0], fechas[fechas.length - 1]] : undefined

  const alternar = (p: string) => {
    if (p === producto) return
    setComparar((actual) => (actual.includes(p) ? actual.filter((x) => x !== p) : [...actual, p]))
  }

  return (
    <>
      <header className="page-header">
        <div>
          <span className="kicker">ANÁLISIS DE PRECIOS</span>
          <h1>Entiende el mejor momento para vender</h1>
          <p>Evolución, estacionalidad y precios por departamento de {nombreProducto.toLowerCase()}.</p>
        </div>
      </header>

      <Panel className="filters-panel">
        <label className="select-filter">
          <span>Producto</span>
          <select value={producto} onChange={(e) => setProducto(e.target.value)}>
            {PRODUCTOS.map((p) => (
              <option key={p} value={p}>
                {NOMBRE_PRODUCTO[p]}
              </option>
            ))}
          </select>
        </label>
        <label className="select-filter">
          <span>Departamento</span>
          <select value={depto} onChange={(e) => setDepto(e.target.value)}>
            <option value={TODOS}>Todos (promedio)</option>
            {departamentos.map((d) => (
              <option key={d} value={d}>
                {titulo(d)}
              </option>
            ))}
          </select>
        </label>
      </Panel>

      <section className="panel" style={{ padding: 26, margin: "20px 0" }}>
        <Encabezado
          titulo={`Evolución del precio — ${nombreProducto}`}
          subtitulo={`Promedio semanal por kilogramo · ${alcance} · del ${semanal.length ? fechaCorta(semanal[0].fecha) : "—"} al ${semanal.length ? fechaCorta(semanal[semanal.length - 1].fecha) : "—"}`}
        />
        {lineasSemanales.length ? (
          <Plot
            data={lineasSemanales}
            layout={{
              autosize: true,
              height: 320,
              margin: { l: 48, r: 12, t: 8, b: 40 },
              paper_bgcolor: "rgba(0,0,0,0)",
              plot_bgcolor: "rgba(0,0,0,0)",
              font: TIPOGRAFIA,
              hovermode: "x unified",
              legend: { orientation: "h", y: 1.12 },
              xaxis: { type: "date", tickformat: "%d %b %Y", gridcolor: "#EEF0EA" },
              yaxis: { tickprefix: "S/ ", gridcolor: "#EEF0EA", rangemode: "tozero" },
            }}
            config={{ displayModeBar: false, responsive: true }}
            style={{ width: "100%" }}
            useResizeHandler
          />
        ) : (
          <p>No hay datos semanales para esta selección.</p>
        )}
      </section>

      <div className="analysis-grid">
        <Panel className="heat-panel">
          <Encabezado
            titulo="Estacionalidad de precios"
            subtitulo="Precio en chacra de cada mes frente al promedio del año (100 = promedio). Más oscuro = más caro."
          />
          <Plot
            data={[mapaCalor]}
            layout={{
              autosize: true,
              height: 230,
              margin: { l: 90, r: 8, t: 8, b: 30 },
              paper_bgcolor: "rgba(0,0,0,0)",
              plot_bgcolor: "rgba(0,0,0,0)",
              font: TIPOGRAFIA,
              yaxis: { autorange: "reversed" },
            }}
            config={{ displayModeBar: false, responsive: true }}
            style={{ width: "100%" }}
            useResizeHandler
          />
        </Panel>

        <Panel className="compare-panel">
          <Encabezado
            titulo="Comparar con otros productos"
            subtitulo="Precio en chacra, promedio mensual en S/ por kg"
            accion={
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {PRODUCTOS.map((p) => (
                  <button
                    key={p}
                    className="outline-button"
                    style={{ opacity: p === producto || comparar.includes(p) ? 1 : 0.45 }}
                    onClick={() => alternar(p)}
                  >
                    {NOMBRE_PRODUCTO[p]}
                  </button>
                ))}
              </div>
            }
          />
          <Plot
            data={lineasMensuales}
            layout={{
              autosize: true,
              height: 280,
              margin: { l: 48, r: 12, t: 8, b: 36 },
              paper_bgcolor: "rgba(0,0,0,0)",
              plot_bgcolor: "rgba(0,0,0,0)",
              font: TIPOGRAFIA,
              hovermode: "x unified",
              showlegend: true,
              legend: { orientation: "h", y: 1.12 },
              xaxis: { type: "date", tickformat: "%b %Y", gridcolor: "#EEF0EA", range: rangoX },
              yaxis: { tickprefix: "S/ ", gridcolor: "#EEF0EA", range: [-0.2, maxY * 1.08] },
              shapes: marcaFuente
                ? [
                    {
                      type: "line",
                      xref: "x",
                      yref: "paper",
                      x0: marcaFuente,
                      x1: marcaFuente,
                      y0: 0,
                      y1: 1,
                      line: { dash: "dot", color: "#9CA3AF", width: 1 },
                    },
                  ]
                : [],
              annotations: marcaFuente
                ? [
                    {
                      x: marcaFuente,
                      y: 1,
                      yref: "paper",
                      text: "desde aquí: panel SIEA",
                      showarrow: false,
                      xanchor: "left",
                      font: { size: 10, color: "#6B7280" },
                    },
                  ]
                : [],
            }}
            config={{ displayModeBar: false, responsive: true }}
            style={{ width: "100%" }}
            useResizeHandler
          />
        </Panel>

        <Panel className="table-panel">
          <Encabezado
            titulo={`${nombreProducto} por departamento`}
            subtitulo={`Último dato de cada departamento, de mayor a menor precio en chacra · Fuente: ${datos.meta.fuente} · corte: ${fechaCorta(datos.meta.ultimo_dato)}`}
            accion={
              <label className="search-box">
                <input
                  value={consulta}
                  onChange={(e) => setConsulta(e.target.value)}
                  placeholder="Buscar departamento"
                />
              </label>
            }
          />
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {["Departamento", "Chacra / kg", "Mayorista / kg", "Minorista / kg", "Recibe el agricultor", "Var. chacra", "Fecha"].map(
                    (h) => (
                      <th key={h}>{h}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {filasVisibles.map((f) => (
                  <tr key={f.departamento}>
                    <td>
                      <span className="crop-dot" />
                      {titulo(f.departamento)}
                    </td>
                    <td>
                      <strong>{soles(f.chacra)}</strong>
                    </td>
                    <td>{soles(f.mayorista)}</td>
                    <td>{soles(f.minorista)}</td>
                    <td>{f.parte == null ? "—" : `${Math.round(f.parte)}%`}</td>
                    <td className={f.variacion == null ? "" : f.variacion >= 0 ? "positive" : "negative"}>
                      {f.variacion == null ? "—" : `${f.variacion >= 0 ? "+" : ""}${f.variacion.toFixed(1)}%`}
                    </td>
                    <td>{fechaCorta(f.fecha)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  )
}
