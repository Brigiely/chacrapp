import { useMemo, useState } from "react"
import { nombreMes } from "./MapaChacra"
import { PRODUCTOS, promedio, soles, titulo, usePreciosMensuales } from "./usePreciosMensuales"

const TODOS = "TODOS"
type Campo = "chacra" | "mayorista" | "minorista"

const campoStyle: React.CSSProperties = {
  border: "1px solid #e6e0cf",
  background: "#faf9f5",
  borderRadius: 12,
  padding: "12px 14px",
  width: "100%",
  boxSizing: "border-box",
  font: "inherit",
  fontWeight: 600,
  color: "inherit",
  outline: "none",
  minWidth: 0,
}

export default function CalculadoraRentabilidad() {
  const { datos, error } = usePreciosMensuales()
  const [producto, setProducto] = useState(PRODUCTOS[0].key)
  const [depto, setDepto] = useState(TODOS)
  const [kg, setKg] = useState("5000")

  // Solo registros del producto que tengan precio en chacra
  const delProducto = useMemo(
    () => (datos ?? []).filter((r) => r.producto === producto && r.chacra != null),
    [datos, producto],
  )
  const departamentos = useMemo(
    () => [...new Set(delProducto.map((r) => r.departamento))].sort(),
    [delProducto],
  )
  const deptoActivo = depto === TODOS || departamentos.includes(depto) ? depto : TODOS

  // Precios del último mes disponible (promedio de los departamentos incluidos)
  const precios = useMemo(() => {
    const filas = delProducto.filter((r) => deptoActivo === TODOS || r.departamento === deptoActivo)
    if (!filas.length) return null
    const meses = [...new Set(filas.map((r) => r.mes))].sort()
    const mes = meses[meses.length - 1]
    const delMes = filas.filter((r) => r.mes === mes)
    const prom = (campo: Campo) => {
      const v = delMes.map((r) => r[campo]).filter((x): x is number => x != null)
      return v.length ? promedio(v) : null
    }
    return { mes, chacra: prom("chacra") as number, mayorista: prom("mayorista"), minorista: prom("minorista") }
  }, [delProducto, deptoActivo])

  const cantidad = Number(kg)
  const cantidadValida = cantidad > 0

  if (error) return <p role="alert">No se pudieron cargar los datos. Revisa la carpeta public/data.</p>
  if (!datos) return <p>Cargando precios…</p>

  // Cálculos: ingreso = kg × precio
  const ingresoChacra = precios && cantidadValida ? cantidad * precios.chacra : null
  const valorMayorista = precios?.mayorista != null && cantidadValida ? cantidad * precios.mayorista : null
  const valorMinorista = precios?.minorista != null && cantidadValida ? cantidad * precios.minorista : null
  // El tramo final de la cadena: minorista si existe, si no mayorista
  const valorFinal = valorMinorista ?? valorMayorista
  const intermediacion = valorFinal != null && ingresoChacra != null ? valorFinal - ingresoChacra : null
  const parteAgricultor = valorFinal && ingresoChacra != null ? (ingresoChacra / valorFinal) * 100 : null

  const filas: { nombre: string; valor: number | null; precio: number | null | undefined; fuerte?: boolean }[] = [
    { nombre: "En chacra (lo que recibes)", valor: ingresoChacra, precio: precios?.chacra, fuerte: true },
    { nombre: "En mercado mayorista", valor: valorMayorista, precio: precios?.mayorista },
    { nombre: "Al consumidor (minorista)", valor: valorMinorista, precio: precios?.minorista },
  ]

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <header className="page-header">
        <div>
          <span className="kicker">HERRAMIENTA PARA NEGOCIAR</span>
          <h1>Calcula cuánto vale tu cosecha</h1>
          <p>Ingresa tu producción y compara lo que recibes en chacra con lo que se paga más adelante.</p>
        </div>
      </header>

      <section className="panel" style={{ display: "grid", gap: 16, padding: 20, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        <label className="select-filter">
          <span>Cultivo</span>
          <select value={producto} onChange={(e) => setProducto(e.target.value)}>
            {PRODUCTOS.map((p) => (
              <option key={p.key} value={p.key}>{p.label}</option>
            ))}
          </select>
        </label>
        <label className="select-filter">
          <span>Departamento</span>
          <select value={deptoActivo} onChange={(e) => setDepto(e.target.value)}>
            <option value={TODOS}>Promedio nacional</option>
            {departamentos.map((d) => (
              <option key={d} value={d}>{titulo(d)}</option>
            ))}
          </select>
        </label>
        <label className="select-filter">
          <span>Cantidad a cosechar (kg)</span>
          <input
            type="number"
            min="1"
            inputMode="numeric"
            style={campoStyle}
            value={kg}
            onChange={(e) => setKg(e.target.value)}
          />
        </label>
      </section>

      {!cantidadValida && (
        <small role="alert" style={{ color: "#b3261e" }}>
          Ingresa una cantidad mayor que cero para ver el cálculo.
        </small>
      )}

      {!precios ? (
        <section className="panel" style={{ padding: 20 }}>
          <p>No hay precios en chacra de este cultivo en esa zona. Prueba con otro departamento o con el promedio nacional.</p>
        </section>
      ) : (
        <section className="panel" style={{ display: "grid", gap: 18, padding: 24 }}>
          <div>
            <h2 style={{ margin: 0 }}>Ingreso estimado en chacra: {ingresoChacra != null ? soles(ingresoChacra) : "—"}</h2>
            <p style={{ margin: "4px 0 0" }}>
              {cantidadValida ? `${cantidad.toLocaleString("es-PE")} kg` : "Sin cantidad"} · precios de {nombreMes(precios.mes)}
            </p>
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            {filas.map((f) => (
              <div
                key={f.nombre}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap",
                  paddingBottom: 8,
                  borderBottom: "1px solid #e6e0cf",
                  fontWeight: f.fuerte ? 700 : 400,
                }}
              >
                <span>
                  {f.nombre}
                  <small style={{ display: "block", fontWeight: 400, color: "#6b7280" }}>
                    {f.precio != null ? `${soles(f.precio)} por kg` : "sin dato en la fuente"}
                  </small>
                </span>
                <span>{f.valor != null ? soles(f.valor) : "—"}</span>
              </div>
            ))}
          </div>

          {parteAgricultor != null && intermediacion != null && (
            <div>
              <strong>Margen de intermediación: {soles(intermediacion)}</strong>
              <div
                role="img"
                aria-label={`Al agricultor le llega el ${Math.round(parteAgricultor)} % del valor final`}
                style={{ display: "flex", height: 22, borderRadius: 6, overflow: "hidden", margin: "8px 0" }}
              >
                <div style={{ width: `${parteAgricultor}%`, background: "#2E7D32" }} />
                <div style={{ flex: 1, background: "#cc9f48" }} />
              </div>
              <small>
                Verde: {Math.round(parteAgricultor)} % se queda con el agricultor. Mostaza: {Math.round(100 - parteAgricultor)} % queda en la
                cadena de distribución.
              </small>
            </div>
          )}

          <small>
            Referencia para negociar con acopiadores, no un precio garantizado. Fuente: SISAP-SIEA, MIDAGRI.
          </small>
        </section>
      )}
    </div>
  )
}