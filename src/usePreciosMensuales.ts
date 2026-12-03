import { useEffect, useState } from "react"

export type Registro = {
  mes: string
  departamento: string
  producto: string
  chacra: number | null
  mayorista: number | null
  minorista: number | null
}

// Mismos productos que ya usa el mapa (public/data/precios_mensual.json)
export const PRODUCTOS = [
  { label: "Papa", key: "PAPA" },
  { label: "Cebolla", key: "CEBOLLA" },
  { label: "Arroz cáscara", key: "ARROZ" },
  { label: "Maíz choclo", key: "CHOCLO" },
]

export const titulo = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()
export const promedio = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
export const soles = (n: number) =>
  `S/ ${n.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export function usePreciosMensuales() {
  const [datos, setDatos] = useState<Registro[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    fetch("/data/precios_mensual.json")
      .then((r) => r.json())
      .then(setDatos)
      .catch(() => setError(true))
  }, [])

  return { datos, error }
}
