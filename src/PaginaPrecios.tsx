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
// Pantalla "Precios" con datos reales (public/data/*.json) y gráficos de Plotly.
// ---------------------------------------------------------------------------

const TODOS = "TODOS"
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"]
const COLOR: Record<string, string> = {
  PAPA: "#2E7D32",
  CEBOLLA: "#F59E0B",
  ARROZ: "#7C5CBF",
  CHOCLO: "#3B82F6",
}
const TIPOGRAFIA = { family: "Inter, system-ui, sans-serif", size: 11, color: "#6B7280" }

type PuntoMensual = { mes: string; precio: number }
type CeldaEstacional = { precio: number; indice: number } | null
type FilaTabla = Semanal & { variacion: number | null }

const media = (valores: number[]) => valores.reduce((a, b) => a + b, 0) / valores.length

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

function ultimosPrecios(semanal: Semanal[]): FilaTabla[] {
  const grupos = new Map<string, Semanal[]>()
  for (const r of semanal) {
    const clave = `${r.producto}|${r.departamento}`
    const lista = grupos.get(clave) ?? []
    lista.push(r)
    grupos.set(clave, lista)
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
    filas.push({ ...ultimo, variacion })
  }
  return filas.sort(
    (a, b) =>
      b.fecha.localeCompare(a.fecha) ||
      PRODUCTOS.indexOf(a.producto) - PRODUCTOS.indexOf(b.producto) ||
      a.departamento.localeCompare(b.departamento),
  )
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

export default function PaginaPrecios() {
  const { datos, error } = usePrecios()
  const [depto, setDepto] = useState(TODOS)
  const [elegidos, setElegidos] = useState<string[]>(["PAPA", "CEBOLLA"])
  const [consulta, setConsulta] = useState("")

  const departamentos = useMemo(
    () => (datos ? [...new Set(datos.mensual.map((r) => r.departamento))].sort() : []),
    [datos],
  )

  const series = useMemo(() => {
    const salida: Record<string, PuntoMensual[]> = {}
    if (datos) for (const p of PRODUCTOS) salida[p] = serieMensual(datos.mensual, p, depto)
    return salida
  }, [datos, depto])

  // Primer mes cuyo precio de chacra no viene del Excel histórico (para marcar el cambio de fuente).
  const primerMesOtraFuente = useMemo(() => {
    if (!datos) return null
    const meses = datos.mensual
      .filter((r) => r.fuente_chacra && r.fuente_chacra !== "excel")
      .map((r) => r.mes)
      .sort()
    return meses[0] ?? null
  }, [datos])

  const tabla = useMemo(() => (datos ? ultimosPrecios(datos.semanal) : []), [datos])
  const filasVisibles = tabla.filter((f) => {
    const q = consulta.trim().toLowerCase()
    if (!q) return true
    return (
      NOMBRE_PRODUCTO[f.producto]?.toLowerCase().includes(q) ||
      f.departamento.toLowerCase().includes(q)
    )
  })

  if (error) return <p>No se pudieron cargar los datos. Revisa que existan los archivos de public/data.</p>
  if (!datos) return <p>Cargando precios…</p>

  // --- Estacionalidad (mapa de calor) ---
  const celdas = PRODUCTOS.map((p) => estacionalidad(series[p] ?? []))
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

  // --- Comparar productos (líneas) ---
  const lineas = elegidos.map((p) => ({
    type: "scatter",
    mode: "lines",
    name: NOMBRE_PRODUCTO[p],
    x: (series[p] ?? []).map((s) => `${s.mes}-01`),
    y: (series[p] ?? []).map((s) => s.precio),
    line: { color: COLOR[p], width: 2.5 },
    hovertemplate: `S/ %{y:.2f}<extra>${NOMBRE_PRODUCTO[p]}</extra>`,
  }))
  const marcaFuente = primerMesOtraFuente ? `${primerMesOtraFuente}-01` : null
  const maxY = Math.max(1, ...lineas.flatMap((l) => l.y))

  const alternar = (p: string) =>
    setElegidos((actual) => (actual.includes(p) ? actual.filter((x) => x !== p) : [...actual, p]))

  return (
    <>
      <header className="page-header">
        <div>
          <span className="kicker">ANÁLISIS DE PRECIOS</span>
          <h1>Entiende el mejor momento para vender</h1>
          <p>Precios en chacra, mayorista y minorista por departamento.</p>
        </div>
      </header>

      <Panel className="filters-panel">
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
            titulo="Comparar productos"
            subtitulo="Precio en chacra, promedio mensual en S/ por kg"
            accion={
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {PRODUCTOS.map((p) => (
                  <button
                    key={p}
                    className="outline-button"
                    style={{ opacity: elegidos.includes(p) ? 1 : 0.45 }}
                    onClick={() => alternar(p)}
                  >
                    {NOMBRE_PRODUCTO[p]}
                  </button>
                ))}
              </div>
            }
          />
          <Plot
            data={lineas}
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
              xaxis: { type: "date", tickformat: "%b %Y", gridcolor: "#EEF0EA" },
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
            titulo="Últimos precios reportados"
            subtitulo={`Último dato de cada producto y departamento · Fuente: ${datos.meta.fuente} · corte: ${fechaCorta(datos.meta.ultimo_dato)}`}
            accion={
              <label className="search-box">
                <input
                  value={consulta}
                  onChange={(e) => setConsulta(e.target.value)}
                  placeholder="Buscar producto o departamento"
                />
              </label>
            }
          />
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {["Producto", "Departamento", "Chacra / kg", "Mayorista / kg", "Minorista / kg", "Var. chacra", "Fecha"].map(
                    (h) => (
                      <th key={h}>{h}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {filasVisibles.map((f) => (
                  <tr key={`${f.producto}-${f.departamento}`}>
                    <td>
                      <span className="crop-dot" />
                      {NOMBRE_PRODUCTO[f.producto] ?? titulo(f.producto)}
                    </td>
                    <td>{titulo(f.departamento)}</td>
                    <td>
                      <strong>{soles(f.chacra)}</strong>
                    </td>
                    <td>{soles(f.mayorista)}</td>
                    <td>{soles(f.minorista)}</td>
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
