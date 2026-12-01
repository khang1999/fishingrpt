"""Operational metrics as CloudWatch Embedded Metric Format lines on stdout.

Lambda ships stdout to CloudWatch Logs, which turns EMF lines into metrics with no client
library or network call. Each distinct metric and dimension value is billed as a custom metric
(about $0.30 a month), but only once something has emitted it. They measure what an HTTP
status cannot: whether the data being served is fresh and valid. Off unless
FISHINGRPT_EMIT_METRICS is set (Terraform sets it in Lambda), so local runs and tests stay quiet.

Each metric is published twice, without dimensions and per Dataset or Provider, so an alarm
can watch the total or one dataset.
"""

import json
import time

from fishingrpt.config import get_settings

NAMESPACE = "FishingReport"


def emit(name: str, value: float = 1, unit: str = "Count", **dimensions: str) -> None:
    if not get_settings().emit_metrics:
        return
    dimensions = {k.capitalize(): v for k, v in dimensions.items()}
    record: dict[str, object] = {
        "_aws": {
            "Timestamp": int(time.time() * 1000),
            "CloudWatchMetrics": [
                {
                    "Namespace": NAMESPACE,
                    "Dimensions": [[], list(dimensions)] if dimensions else [[]],
                    "Metrics": [{"Name": name, "Unit": unit}],
                }
            ],
        },
        name: value,
        **dimensions,
    }
    print(json.dumps(record, separators=(",", ":")), flush=True)
