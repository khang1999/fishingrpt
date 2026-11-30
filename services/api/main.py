from fastapi import FastAPI
from pydantic import BaseModel
from typing import Literal
from mangum import Mangum

app = FastAPI(title="Fishing Report API", version="0.1.0")

# AWS Lambda handler (via API Gateway)
handler = Mangum(app, lifespan="off")

class Location(BaseModel):
    id: str
    name: str
    timezone: str

class Forecast(BaseModel):
    location: Location
    status: Literal['not_connected'] = 'not_connected'
    tides: list = []
    solunar: list = []
    weather: list = []

LOCATION = Location(id='rudee-inlet', name='Rudee Inlet', timezone='America/New_York')

@app.get('/health')
def health():
    return {'status': 'ok'}

@app.get('/v1/locations', response_model=list[Location])
def locations():
    return [LOCATION]

@app.get('/v1/forecast/rudee-inlet', response_model=Forecast)
def forecast():
    return Forecast(location=LOCATION)
