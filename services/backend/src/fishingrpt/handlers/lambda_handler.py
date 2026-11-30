"""AWS Lambda handler using Mangum."""

from mangum import Mangum

from fishingrpt.api.main import app

# Lambda handler entry point
handler = Mangum(app, lifespan="off")
