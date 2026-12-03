import { useMemo } from "react"
import { nombreMes } from "./MapaChacra"
import { PRODUCTOS, promedio, soles, titulo, usePreciosMensuales, type Registro } from "./usePreciosMensuales"

// Variación (en %) a partir de la cual se considera alza o caída
const UMBRAL = 5

type Estado = "oportunidad" | "estable" | "caida"

type Ficha = {
  label: string
  variacion: number
  mes: string
  anterior: string
  mejor: { departamento: string; precio: number }
  estado: Estado
}

const ESTILO: Record<Estado, { color: string; fondo: string; titulo: string }> = {
  oportunidad: { color: "#2E7D32", fondo: "#e4f1e5", titulo: "Oportunidad de venta" },
  estable: { color: "#8a6410", fondo: "#f6ecd0", titulo: "Estabilidad" },
  caida: { color: "#b3261e", fondo: "#f9e0de", titulo: "Alerta de caída" },
}

function calcularFicha(datos: Registro[], key: string, label: string): Ficha | null {
  const filas = datos.filter((r) => r.producto === key && r.chacra != null)
  const meses = [...new Set(filas.map((r) => r.mes))].sort()
  if (meses.length < 2) return null
  const mes = meses[meses.length - 1]
  const anterior = meses[meses.length - 2]

  // Se compara cada departamento consigo mismo entre los dos meses
  const antes = new Map(filas.filter((r) => r.mes === anterior).map((r) => [r.departamento, r.chacra as number]))
  const actuales = filas.filter((r) => r.mes === mes)
  const cambios = actuales
    .filter((r) => (antes.get(r.departamento) ?? 0) > 0)
    .map((r) => (((r.chacra as number) - (antes.get(r.departamento) as number)) / (antes.get(r.departamento) as number)) * 100)
  if (!cambios.length) return null

  const variacion = promedio(cambios)
  const top = actuales.reduce((a, b) => ((b.chacra as number) > (a.chacra as number) ? b : a))
  const estado: Estado = variacion >= UMBRAL ? "oportunidad" : variacion <= -UMBRAL ? "caida" : "estable"

  return { label, variacion, mes, anterior, estado, mejor: { departamento: top.departamento, precio: top.chacra as number } }
}

function mensaje(f: Ficha) {
  const v = `${f.variacion >= 0 ? "+" : ""}${f.variacion.toFixed(1)} %`
  const desde = nombreMes(f.anterior)
  if (f.estado === "oportunidad") return `Los precios de ${f.label} suben (${v} desde ${desde}). Buen momento para negociar.`
  if (f.estado === "caida") return `Los precios de ${f.label} bajan (${v} desde ${desde}). Compara compradores antes de vender.`
  return `${f.label} mantiene un precio estable (${v} desde ${desde}).`
}

export default function PanelAlertas() {
  const { datos, error } = usePreciosMensuales()

  const fichas = useMemo(
    () => (datos ? PRODUCTOS.map((p) => calcularFicha(datos, p.key, p.label)).filter((f): f is Ficha => f !== null) : []),
    [datos],
  )

  if (error) return <p role="alert">No se pudieron cargar los datos. Revisa la carpeta public/data.</p>
  if (!datos) return <p>Cargando alertas…</p>

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <header className="page-header">
        <div>
          <span className="kicker">ALERTAS DE MERCADO</span>
          <h1>Oportunidades para vender mejor</h1>
          <p>Comparamos el precio en chacra de cada cultivo con el mes anterior para avisarte cuándo conviene mover tu cosecha.</p>
        </div>
      </header>

      {fichas.length === 0 ? (
        <section className="panel" style={{ padding: 20 }}>
          <p>Todavía no hay dos meses de datos para calcular variaciones.</p>
        </section>
      ) : (
        <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
          {fichas.map((f) => {
            const e = ESTILO[f.estado]
            return (
              <article
                key={f.label}
                className="panel"
                style={{ borderLeft: `6px solid ${e.color}`, display: "grid", gap: 8, alignContent: "start", padding: "18px 20px" }}
              >
                <span
                  style={{
                    justifySelf: "start",
                    background: e.fondo,
                    color: e.color,
                    fontWeight: 700,
                    fontSize: 13,
                    padding: "3px 10px",
                    borderRadius: 999,
                  }}
                >
                  {e.titulo}
                </span>
                <h2 style={{ margin: 0 }}>{f.label}</h2>
                <strong style={{ fontSize: 28, color: e.color }}>
                  {f.estado === "oportunidad" ? "↑ " : f.estado === "caida" ? "↓ " : "→ "}
                  {f.variacion >= 0 ? "+" : ""}
                  {f.variacion.toFixed(1)} %
                </strong>
                <p style={{ margin: 0 }}>{mensaje(f)}</p>
                <small>
                  Mejor pago en chacra: {titulo(f.mejor.departamento)} ({soles(f.mejor.precio)} por kg) · {nombreMes(f.mes)}
                </small>
              </article>
            )
          })}
        </div>
      )}

      <small>
        Variación promedio entre departamentos con dato en ambos meses. Se marca alza o caída desde ±{UMBRAL} %. Fuente: SISAP-SIEA, MIDAGRI.
      </small>
    </div>
  )
}