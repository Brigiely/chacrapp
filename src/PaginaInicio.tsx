import { useMemo } from "react"
import { NOMBRE_PRODUCTO, PRODUCTOS, soles, usePrecios, type Semanal } from "./datos"

// ---------------------------------------------------------------------------
// Inicio: panorama general. Una tarjeta por producto, los hechos más relevantes
// de la semana y accesos a las demás pantallas. El detalle vive en Precios y Mapa.
//
// Imágenes (opcionales): si existen estos archivos en public/img se muestran; si no,
// la pantalla se ve bien igual (fondo de color y degradado).
// ---------------------------------------------------------------------------

const IMAGEN_PORTADA = "/agricultor-atardecer.jpg"
const IMAGENES: Record<string, string> = {
  PAPA: "/img/papa.jpg",
  CEBOLLA: "/img/cebolla.jpg",
  ARROZ: "/img/arroz.jpg",
  CHOCLO: "/img/choclo.jpg",
}
// Mismos colores que los gráficos de la pantalla Precios, para que cada producto se reconozca.
const COLOR: Record<string, string> = {
  PAPA: "#2E7D32",
  CEBOLLA: "#F59E0B",
  ARROZ: "#7C5CBF",
  CHOCLO: "#3B82F6",
}

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"]
const VERDE = "#2E7D32"
const NARANJA = "#B45309"
const TEXTO = "#1F2937"
const TEXTO_SUAVE = "#6B7280"

type PuntoSemanal = {
  fecha: string
  chacra: number | null
  mayorista: number | null
  minorista: number | null
}

type ResumenProducto = {
  producto: string
  fecha: string | null
  chacra: number | null
  mayorista: number | null
  minorista: number | null
  variacion: number | null // % de la chacra frente a la semana anterior
  parte: number | null // % del precio minorista que recibe el agricultor
}

type Destacado = { titulo: string; texto: string }
type NombreIcono = "chevron" | "chart" | "map"

const RUTAS: Record<NombreIcono, React.ReactNode> = {
  chevron: <path d="m9 18 6-6-6-6" />,
  chart: <path d="M4 19V9m6 10V5m6 14v-7m5 7H2" />,
  map: (
    <>
      <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z" />
      <path d="M9 3v15m6-12v15" />
    </>
  ),
}

function Icono({ nombre, tamano = 20 }: { nombre: NombreIcono; tamano?: number }) {
  return (
    <svg
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {RUTAS[nombre]}
    </svg>
  )
}

const media = (valores: number[]) => valores.reduce((a, b) => a + b, 0) / valores.length

const promedioNoNulo = (valores: (number | null)[]) => {
  const utiles = valores.filter((v): v is number => v != null)
  return utiles.length ? media(utiles) : null
}

function fechaCorta(iso: string) {
  const [anio, mes, dia] = iso.split("-")
  return `${Number(dia)} ${MESES[Number(mes) - 1].toLowerCase()} ${anio}`
}

const nombre = (p: string) => NOMBRE_PRODUCTO[p] ?? p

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

// Para comparar niveles se usan solo los departamentos que tienen los tres precios.
function resumir(semanal: Semanal[], producto: string): ResumenProducto {
  const filas = semanal.filter((r) => r.producto === producto)
  const completas = filas.filter((r) => r.chacra != null && r.mayorista != null && r.minorista != null)
  const serie = serieSemanal(completas.length ? completas : filas)
  const conChacra = serie.filter((p): p is PuntoSemanal & { chacra: number } => p.chacra != null)
  const ultimo = conChacra.length ? conChacra[conChacra.length - 1] : null
  const previo = conChacra.length > 1 ? conChacra[conChacra.length - 2] : null

  const variacion =
    ultimo && previo && previo.chacra > 0 ? (ultimo.chacra / previo.chacra - 1) * 100 : null
  const parte =
    completas.length && ultimo && ultimo.minorista != null && ultimo.minorista > 0
      ? Math.min(100, Math.max(0, (ultimo.chacra / ultimo.minorista) * 100))
      : null

  return {
    producto,
    fecha: ultimo ? ultimo.fecha : null,
    chacra: ultimo ? ultimo.chacra : null,
    mayorista: ultimo ? ultimo.mayorista : null,
    minorista: ultimo ? ultimo.minorista : null,
    variacion,
    parte,
  }
}

// Hechos de la semana, calculados con los datos (no escritos a mano).
function destacados(resumenes: ResumenProducto[]): Destacado[] {
  const salida: Destacado[] = []

  const conVariacion = resumenes.filter((r): r is ResumenProducto & { variacion: number } => r.variacion != null)
  if (conVariacion.length) {
    const m = [...conVariacion].sort((a, b) => Math.abs(b.variacion) - Math.abs(a.variacion))[0]
    salida.push({
      titulo: "Mayor movimiento de la semana",
      texto: `${nombre(m.producto)} ${m.variacion >= 0 ? "subió" : "bajó"} ${Math.abs(m.variacion).toFixed(1)}% en chacra frente a la semana anterior.`,
    })
  }

  const conParte = resumenes.filter((r): r is ResumenProducto & { parte: number } => r.parte != null)
  if (conParte.length) {
    const m = [...conParte].sort((a, b) => a.parte - b.parte)[0]
    salida.push({
      titulo: "El agricultor que menos recibe",
      texto: `${nombre(m.producto)}: al agricultor le llega solo el ${Math.round(m.parte)}% de lo que paga el consumidor.`,
    })
  }

  const conBrecha = resumenes.filter(
    (r): r is ResumenProducto & { chacra: number; minorista: number } =>
      r.parte != null && r.chacra != null && r.minorista != null,
  )
  if (conBrecha.length) {
    const m = [...conBrecha].sort((a, b) => b.minorista - b.chacra - (a.minorista - a.chacra))[0]
    salida.push({
      titulo: "Mayor diferencia en soles",
      texto: `${nombre(m.producto)}: el consumidor paga S/ ${(m.minorista - m.chacra).toFixed(2)} más por kilo de lo que recibe el agricultor.`,
    })
  }
  return salida
}

function Panel({ children }: { children: React.ReactNode }) {
  return <section className="panel" style={{ padding: 26 }}>{children}</section>
}

const linea = { display: "block", marginTop: 6, fontSize: 13.5, color: TEXTO_SUAVE, lineHeight: 1.45 } as const

// Si la imagen no existe, se oculta y queda el fondo de color.
const ocultar = (e: { currentTarget: { style: { display: string } } }) => {
  e.currentTarget.style.display = "none"
}

export default function PaginaInicio({
  onElegirProducto,
  onIr,
}: {
  onElegirProducto: (producto: string) => void
  onIr: (destino: "precios" | "mapa") => void
}) {
  const { datos, error } = usePrecios()
  const resumenes = useMemo(
    () => (datos ? PRODUCTOS.map((p) => resumir(datos.semanal, p)) : []),
    [datos],
  )
  const hechos = useMemo(() => destacados(resumenes), [resumenes])

  if (error) return <p>No se pudieron cargar los datos. Revisa que existan los archivos de public/data.</p>
  if (!datos) return <p>Cargando precios…</p>

  const partes = resumenes.map((r) => r.parte).filter((p): p is number => p != null)
  const lectura = partes.length
    ? `Del precio que paga el consumidor, al agricultor le llega entre ${Math.round(Math.min(...partes))}% y ${Math.round(Math.max(...partes))}% según el producto.`
    : "Compara lo que recibe el agricultor con lo que se paga en el mercado."

  const accesos = [
    { destino: "precios" as const, icono: "chart" as const, titulo: "Precios", texto: "Cuándo conviene vender: estacionalidad, evolución y tabla por departamento." },
    { destino: "mapa" as const, icono: "map" as const, titulo: "Mapa", texto: "Dónde se paga más o menos: precios en chacra por departamento." },
  ]

  return (
    <>
      {/* Portada */}
      <header
        style={{
          borderRadius: 22,
          padding: "40px 44px",
          marginBottom: 22,
          minHeight: 210,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 10,
          color: "#fff",
          backgroundColor: "#1F5F2B",
          backgroundImage: `linear-gradient(90deg, rgba(18,58,28,.94) 0%, rgba(18,58,28,.62) 55%, rgba(18,58,28,.25) 100%), url(${IMAGEN_PORTADA})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: 1.6, color: "#A7D7A0" }}>
          RESUMEN DEL MERCADO
        </span>
        <h1 style={{ margin: 0, fontSize: 40, lineHeight: 1.15, color: "#fff", maxWidth: 720 }}>
          Precios agrícolas al alcance del productor
        </h1>
        <p style={{ margin: 0, fontSize: 17, lineHeight: 1.5, maxWidth: 640, color: "rgba(255,255,255,.88)" }}>
          {lectura}
        </p>
        <span
          style={{
            alignSelf: "flex-start",
            marginTop: 6,
            padding: "6px 14px",
            borderRadius: 999,
            fontSize: 12.5,
            background: "rgba(255,255,255,.16)",
            color: "#fff",
          }}
        >
          Último dato: {fechaCorta(datos.meta.ultimo_dato)} · {datos.meta.fuente}
        </span>
      </header>

      {/* Una tarjeta por producto */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 18 }}>
        {resumenes.map((r) => {
          const color = COLOR[r.producto] ?? VERDE
          return (
            <article
              className="panel"
              key={r.producto}
              onClick={() => onElegirProducto(r.producto)}
              style={{ padding: 0, overflow: "hidden", cursor: "pointer", borderTop: `4px solid ${color}` }}
            >
              <div style={{ position: "relative", height: 130, background: `${color}26` }}>
                <img
                  src={IMAGENES[r.producto]}
                  alt={nombre(r.producto)}
                  loading="lazy"
                  onError={ocultar}
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
                />
                <span
                  style={{
                    position: "absolute",
                    left: 14,
                    bottom: 12,
                    padding: "5px 14px",
                    borderRadius: 999,
                    fontSize: 15,
                    fontWeight: 700,
                    color: TEXTO,
                    background: "rgba(255,255,255,.94)",
                  }}
                >
                  {nombre(r.producto)}
                </span>
              </div>

              <div style={{ padding: "18px 20px 20px" }}>
                <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.1, color: TEXTO }}>{soles(r.chacra)}</div>
                <span style={linea}>{r.chacra != null ? "en chacra, por kilogramo" : "sin dato de chacra"}</span>
                <span style={{ ...linea, color: r.variacion != null && r.variacion < 0 ? NARANJA : VERDE, fontWeight: 600 }}>
                  {r.variacion == null
                    ? "sin semana anterior"
                    : `${r.variacion >= 0 ? "↑ +" : "↓ "}${r.variacion.toFixed(1)}% vs. semana anterior`}
                </span>

                {r.parte != null ? (
                  <>
                    <div
                      aria-label={`El agricultor recibe ${Math.round(r.parte)} por ciento`}
                      style={{ height: 8, borderRadius: 4, background: "#E6EBDD", overflow: "hidden", marginTop: 18 }}
                    >
                      <div style={{ width: `${r.parte}%`, height: "100%", background: color }} />
                    </div>
                    <span style={{ ...linea, color: TEXTO }}>
                      <b>{Math.round(r.parte)}%</b> del precio al consumidor llega al agricultor
                    </span>
                    <span style={linea}>
                      Mayorista {soles(r.mayorista)} · Minorista {soles(r.minorista)}
                    </span>
                  </>
                ) : (
                  <span style={{ ...linea, marginTop: 18 }}>Sin datos de minorista para comparar</span>
                )}

                <span
                  style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 18, fontSize: 14, fontWeight: 700, color: VERDE }}
                >
                  Ver análisis <Icono nombre="chevron" tamano={15} />
                </span>
              </div>
            </article>
          )
        })}
      </div>

      <p style={{ margin: "14px 4px 0", fontSize: 12.5, color: TEXTO_SUAVE }}>
        Los porcentajes comparan el precio en chacra con el minorista, usando solo los departamentos que reportan los
        tres precios. Fuente: {datos.meta.fuente}.
      </p>

      {/* Hechos de la semana y accesos */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 18, marginTop: 24 }}>
        <Panel>
          <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>Lo más importante de la semana</h2>
          {hechos.length ? (
            hechos.map((h) => (
              <div key={h.titulo} style={{ padding: "14px 0", borderTop: "1px solid #EEF0EA" }}>
                <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: NARANJA, letterSpacing: 0.6 }}>
                  {h.titulo.toUpperCase()}
                </span>
                <span style={{ display: "block", marginTop: 5, fontSize: 15, lineHeight: 1.5, color: TEXTO }}>{h.texto}</span>
              </div>
            ))
          ) : (
            <p>No hay suficientes datos para calcular los hechos de la semana.</p>
          )}
        </Panel>

        <Panel>
          <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>Sigue explorando</h2>
          {accesos.map((a) => (
            <div
              key={a.destino}
              onClick={() => onIr(a.destino)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "16px 0",
                borderTop: "1px solid #EEF0EA",
                cursor: "pointer",
              }}
            >
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  color: VERDE,
                  background: "#E6F1E3",
                  flexShrink: 0,
                }}
              >
                <Icono nombre={a.icono} tamano={21} />
              </span>
              <div style={{ flex: 1 }}>
                <span style={{ display: "block", fontSize: 16, fontWeight: 700, color: TEXTO }}>{a.titulo}</span>
                <span style={{ display: "block", marginTop: 3, fontSize: 14, color: TEXTO_SUAVE, lineHeight: 1.45 }}>
                  {a.texto}
                </span>
              </div>
              <span style={{ color: VERDE }}>
                <Icono nombre="chevron" tamano={20} />
              </span>
            </div>
          ))}
        </Panel>
      </div>
    </>
  )
}