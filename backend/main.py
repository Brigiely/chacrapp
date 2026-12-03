
from pathlib import Path
import json

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

# Ruta de los datos procesados
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data" / "processed"

app = FastAPI(
    title="AgroPrecios API",
    description="API de consulta de precios agrícolas del Perú",
    version="1.0.0"
)

# Permitir la conexión con el frontend React durante el desarrollo
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def cargar_json(nombre_archivo: str):
    ruta = DATA_DIR / nombre_archivo

    if not ruta.exists():
        raise HTTPException(
            status_code=404,
            detail=f"No se encontró el archivo {nombre_archivo}"
        )

    try:
        with ruta.open("r", encoding="utf-8") as archivo:
            return json.load(archivo)
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise HTTPException(
            status_code=500,
            detail=f"El archivo {nombre_archivo} no contiene JSON válido"
        )


@app.get("/")
def inicio():
    return {
        "mensaje": "Bienvenido a la API de AgroPrecios",
        "estado": "activa"
    }


@app.get("/api/precios/mensual")
def obtener_precios_mensuales():
    return cargar_json("precios_mensual.json")


@app.get("/api/precios/semanal")
def obtener_precios_semanales():
    return cargar_json("precios_semanal.json")


@app.get("/api/meta")
def obtener_metadatos():
    return cargar_json("meta.json")
