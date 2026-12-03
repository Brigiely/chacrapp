import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, GeoJSON, useMap } from "react-leaflet";
import L from "leaflet";
import type { Layer, PathOptions } from "leaflet";
import type { Feature, FeatureCollection } from "geojson";
import "leaflet/dist/leaflet.css";
import PaginaInicio from "./PaginaInicio"
import PaginaPrecios from "./PaginaPrecios"

type Registro = {
  mes: string;
  departamento: string;
  producto: string;
  chacra: number | null;
  mayorista: number | null;
  minorista: number | null;
  pct_vs_mayorista: number | null;
  pct_vs_minorista: number | null;
  fuente_chacra: string | null;
};

type Meta = { fuente: string; ultimo_dato: string; primer_mes: string; minorista_desde: string };

// Lo que MapaChacra le avisa a App: departamentos con precio para el producto y mes elegidos
export type ResumenDepto = { departamento: string; precio: number };

type Props = {
  producto: string;       // clave: "PAPA" | "CEBOLLA" | "ARROZ" | "CHOCLO" (viene del filtro de App)
  departamento: string;   // "Todos los departamentos" o el nombre de un departamento
  mostrarCalor: boolean;  // true = gradiente por precio, false = verde plano (solo disponibilidad)
  mes: string;            // mes elegido en "Filtrar mercados" (formato "2020-02")
  onResumen?: (items: ResumenDepto[]) => void;
  onMeses?: (meses: string[]) => void;      // meses disponibles para el producto elegido
  onMesAjustado?: (mes: string) => void;    // pide a App cambiar el mes si no existe para este producto
};

const TODOS = "Todos los departamentos";
const COLORES = ["#f2dfa0", "#e2c071", "#cc9f48", "#a8782a", "#6f4a14"]; // mostaza: de menor a mayor precio
const COLOR_PLANO = "#B8862B"; // mostaza amarronado: mapa de calor apagado (no se confunde con el verde del mapa)
const SIN_DATO = "#e6e0cf"; // arena cálida, del mismo tono del fondo de la app (antes gris)

const fmt = (n: number | null | undefined) => (n == null ? "sin dato" : `S/ ${n.toFixed(2)}`);
export const nombreMes = (m: string) => {
  const t = new Date(`${m}-15T12:00:00`).toLocaleDateString("es-PE", { month: "long", year: "numeric" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

// Compara nombres sin tildes ni mayúsculas ("JUNIN" = "Junín")
const norm = (s: string | null | undefined) =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const titulo = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

// Mueve el mapa al departamento elegido (o vuelve a todo el Perú)
function AjustarVista({ geo, departamento }: { geo: FeatureCollection; departamento: string }) {
  const map = useMap();
  useEffect(() => {
    if (departamento === TODOS) {
      map.setView([-9.2, -75], 5);
      return;
    }
    const f = geo.features.find((x) => norm(x.properties?.NOMBDEP) === norm(departamento));
    if (f) map.fitBounds(L.geoJSON(f as any).getBounds(), { padding: [30, 30] });
  }, [departamento, geo, map]);
  return null;
}

export default function MapaChacra({ producto, departamento, mostrarCalor, mes, onResumen, onMeses, onMesAjustado }: Props) {
  const [datos, setDatos] = useState<Registro[]>([]);
  const [geo, setGeo] = useState<FeatureCollection | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/data/precios_mensual.json").then((r) => r.json()),
      fetch("/data/departamentos.geojson").then((r) => r.json()),
      fetch("/data/meta.json").then((r) => r.json()),
    ])
      .then(([d, g, m]) => {
        setDatos(d);
        setGeo(g);
        setMeta(m);
      })
      .catch(() => setError("No se pudieron cargar los datos. Revisa la carpeta public/data."));
  }, []);

  // Meses que tienen al menos un precio en chacra para el producto elegido
  const meses = useMemo(
    () =>
      [...new Set(datos.filter((r) => r.producto === producto && r.chacra != null).map((r) => r.mes))].sort(),
    [datos, producto]
  );

  // Si el mes elegido no existe para este producto, usa el último disponible
  useEffect(() => {
    onMeses?.(meses);
  }, [meses]);

  useEffect(() => {
    if (meses.length && !meses.includes(mes)) onMesAjustado?.(meses[meses.length - 1]);
  }, [meses, mes]);

  const porDepto = useMemo(() => {
    const mapa = new Map<string, Registro>();
    datos.filter((r) => r.producto === producto && r.mes === mes).forEach((r) => mapa.set(r.departamento, r));
    return mapa;
  }, [datos, producto, mes]);

  // Departamentos con precio: se lo avisamos a App para el contador y la lista de la izquierda
  const resumen = useMemo<ResumenDepto[]>(
    () =>
      [...porDepto.values()]
        .filter((r) => r.chacra != null)
        .map((r) => ({ departamento: titulo(r.departamento), precio: r.chacra as number })),
    [porDepto]
  );
  useEffect(() => {
    onResumen?.(resumen);
  }, [resumen]);

  // Cortes de color en 5 tramos iguales entre el mínimo y el máximo del mes
  const { min, max } = useMemo(() => {
    const v = [...porDepto.values()].map((r) => r.chacra).filter((x): x is number => x != null);
    return { min: Math.min(...v), max: Math.max(...v) };
  }, [porDepto]);

  const color = (precio: number | null | undefined) => {
    if (precio == null || !isFinite(min)) return SIN_DATO;
    const t = max === min ? 0 : (precio - min) / (max - min);
    return COLORES[Math.min(COLORES.length - 1, Math.floor(t * COLORES.length))];
  };

  const estilo = (f?: Feature): PathOptions => {
    const nombre: string | undefined = f?.properties?.NOMBDEP;
    const precio = nombre ? porDepto.get(nombre)?.chacra : null;
    const seleccionado = departamento !== TODOS && norm(nombre) === norm(departamento);
    const activo = departamento === TODOS || seleccionado;

    // Sin dato: el departamento queda transparente y deja ver el mapa de fondo (se mimetiza).
    // Solo se tiñe suavemente si es el departamento elegido, para que se note la selección.
    if (precio == null) {
      return {
        fillColor: SIN_DATO,
        fillOpacity: seleccionado ? 0.35 : 0,
        color: "#6f7468",
        opacity: activo ? 0.55 : 0.25,
        weight: seleccionado ? 1.8 : 0.7,
      };
    }

    return {
      fillColor: mostrarCalor ? color(precio) : COLOR_PLANO,
      fillOpacity: activo ? 0.9 : 0.25, // los departamentos no elegidos se atenúan
      color: "#ffffff",
      weight: activo ? 1.5 : 0.8,
    };
  };

  const alCrearCapa = (f: Feature, capa: Layer) => {
    const nombre: string = f.properties?.NOMBDEP;
    const r = porDepto.get(nombre);
    const t = titulo(nombre);
    const html = r
      ? `<strong>${t}</strong><br/>Chacra: ${fmt(r.chacra)}<br/>Mayorista: ${fmt(r.mayorista)}<br/>Minorista: ${fmt(r.minorista)}` +
        (r.pct_vs_minorista != null
          ? `<br/>Al agricultor le llega el ${Math.round(r.pct_vs_minorista * 100)} % del precio minorista`
          : "")
      : `<strong>${t}</strong><br/>Sin dato en la fuente`;
    capa.bindTooltip(html, { sticky: true });
  };

  if (error) return <p role="alert">{error}</p>;
  if (!geo || !mes) return <p>Cargando mapa…</p>;

  const pasos = COLORES.map((c, i) => ({
    c,
    desde: min + ((max - min) * i) / COLORES.length,
  }));

  return (
    <section style={{ display: "grid", gap: 10, padding: 16 }}>
      <div style={{ position: "relative" }}>
        <MapContainer
          center={[-9.2, -75]}
          zoom={5}
          style={{ height: 520, width: "100%", borderRadius: 8 }}
          scrollWheelZoom={false}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {/* key: fuerza a redibujar los polígonos cuando cambia cualquier filtro */}
          <GeoJSON
            key={`${producto}-${mes}-${mostrarCalor}-${departamento}`}
            data={geo}
            style={estilo}
            onEachFeature={alCrearCapa}
          />
          <AjustarVista geo={geo} departamento={departamento} />
        </MapContainer>

        <div
          style={{
            position: "absolute", left: 12, bottom: 24, zIndex: 1000, background: "#fff",
            padding: "8px 10px", borderRadius: 6, fontSize: 12, boxShadow: "0 1px 4px rgba(0,0,0,.25)",
          }}
        >
          {mostrarCalor && isFinite(min) ? (
            <>
              <div style={{ marginBottom: 4 }}>Precio en chacra (S/ por kg)</div>
              {pasos.map((p) => (
                <div key={p.c} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 14, height: 14, background: p.c, display: "inline-block" }} />
                  desde {p.desde.toFixed(2)}
                </div>
              ))}
            </>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 14, height: 14, background: COLOR_PLANO, display: "inline-block" }} />
              con precio disponible
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 14, height: 14, background: "transparent", border: "1px solid #6f7468", boxSizing: "border-box", display: "inline-block" }} />
            sin dato en la fuente
          </div>
        </div>
      </div>

      {meta && (
        <small>
          Fuente: {meta.fuente}. Datos hasta el {meta.ultimo_dato}. Precio de referencia, no garantizado.
        </small>
      )}
    </section>
  );
}
