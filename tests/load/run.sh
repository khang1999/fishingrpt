#!/bin/bash
# Run a load-test scenario against a deployed stage, or the provider-outage test locally.
#
#   BASE_URL=https://d2q2lgy7z7kqaa.cloudfront.net ./run.sh warm               # prime every dataset
#   BASE_URL=... ./run.sh cold                                                 # empty the edge and S3 caches
#   BASE_URL=... VUS=100 ./run.sh capacity|same-location|different-locations|crawler
#   BASE_URL=... ./run.sh stampede                                             # cold burst; counts Lambda calls
#   ./run.sh outage                                                            # local backend, providers down
#
# Variables: STAGE (staging), AWS_PROFILE (khangnguyen), K6 (k6), and each script's own
# (VUS, DURATION, WARM, ...). Results are also written to tests/load/results/<name>.json.

set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
STAGE="${STAGE:-staging}"
export AWS_PROFILE="${AWS_PROFILE:-khangnguyen}"
K6="${K6:-k6}"
REGION=us-east-1
mkdir -p "$HERE/results"

k6_run() { # script name
    local name="${2:-$1}"
    "$K6" run --quiet --no-color --summary-export "$HERE/results/$name.json" "$HERE/$1.js"
}

distribution_id() {
    terraform -chdir="$HERE/../../infra/terraform" output -raw cloudfront_distribution_id
}

cold() {
    # The edge cache, then the S3 dataset cache behind Lambda. Provider results that warm
    # Lambda instances hold for up to ten minutes are not cleared; they only reduce provider load.
    aws cloudfront create-invalidation --distribution-id "$(distribution_id)" --paths "/api/*" \
        --region "$REGION" --no-cli-pager >/dev/null
    aws s3 rm "s3://fishingrpt-$STAGE-data/cache/" --recursive --region "$REGION" --only-show-errors
    echo "Caches emptied. Invalidations take up to a minute to finish."
    sleep 60
}

lambda_invocations() { # start end
    aws cloudwatch get-metric-statistics --namespace AWS/Lambda --metric-name Invocations \
        --dimensions "Name=FunctionName,Value=fishingrpt-$STAGE-api" \
        --start-time "$1" --end-time "$2" --period 60 --statistics Sum \
        --query 'sum(Datapoints[].Sum)' --output text --region "$REGION"
}

outage() {
    local port=8765 hang_port=8766 cache dir pids=()
    dir="$HERE/../../services/backend"
    cache="$(mktemp -d)"
    cleanup() { for p in "${pids[@]:-}"; do kill "$p" 2>/dev/null || true; done; rm -rf "$cache"; }
    trap cleanup EXIT
    # Datasets expire after 5 seconds but stay on disk 30 times longer, so a failed refresh
    # has something stale to fall back on
    local env=(FISHINGRPT_CACHE_BACKEND=local "FISHINGRPT_CACHE_DIR=$cache"
        FISHINGRPT_TTL_TIDES=5 FISHINGRPT_TTL_ASTRONOMY=5 FISHINGRPT_TTL_WEATHER=5 FISHINGRPT_TTL_WATER=5)

    serve() { # extra env...
        (cd "$dir" && env "${env[@]}" "$@" .venv/bin/uvicorn fishingrpt.api.main:app --port "$port" --log-level warning) &
        pids+=($!)
        for _ in $(seq 1 30); do curl -fs "http://localhost:$port/health" >/dev/null 2>&1 && return; sleep 0.5; done
        echo "backend did not start"; exit 1
    }

    echo "== Phase 1: providers up, fill the cache"
    serve
    API_URL="http://localhost:$port" "$K6" run --quiet "$HERE/warm.js" >/dev/null
    kill "${pids[-1]}"; sleep 6 # let every entry expire

    if [ "${HANG:-0}" = "1" ]; then
        # A provider that accepts connections and never answers: requests only end by timing out
        python3 -c "import socket,time
s=socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(('127.0.0.1', $hang_port)); s.listen(128)
conns=[]
while True: conns.append(s.accept())" &
        pids+=($!)
        sleep 1
        proxy="http://127.0.0.1:$hang_port"
    else
        proxy="http://127.0.0.1:9" # nothing listens: connections are refused at once
    fi

    echo "== Phase 2: providers down, expired data in the cache (expect stale)"
    serve HTTPS_PROXY="$proxy" HTTP_PROXY="$proxy" FISHINGRPT_PROVIDER_TIMEOUT="${PROVIDER_TIMEOUT:-3}"
    API_URL="http://localhost:$port" EXPECT=stale k6_run outage outage-stale
    kill "${pids[-1]}"

    echo "== Phase 3: providers down, nothing cached (expect clean 502)"
    rm -rf "${cache:?}"/*
    serve HTTPS_PROXY="$proxy" HTTP_PROXY="$proxy" FISHINGRPT_PROVIDER_TIMEOUT="${PROVIDER_TIMEOUT:-3}"
    API_URL="http://localhost:$port" EXPECT=fail k6_run outage outage-empty
}

case "${1:-}" in
    warm)
        "$K6" run --quiet "$HERE/warm.js" >/dev/null
        echo "Warmed every dataset for every location." ;;
    cold) cold ;;
    capacity) k6_run capacity "capacity-${VUS:-10}vu$([ "${WARM:-}" = 1 ] && echo -warm || echo -cold)" ;;
    same-location | different-locations | crawler) k6_run "$1" ;;
    stampede)
        cold
        start="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
        k6_run stampede
        end="$(date -u -d '+2 minutes' +%Y-%m-%dT%H:%M:%SZ)"
        echo "Waiting for CloudWatch, then counting Lambda invocations since $start ..."
        sleep 240
        echo "Lambda invocations during the burst: $(lambda_invocations "$start" "$end") (for ${VUS:-200} simultaneous requests)" ;;
    outage) outage ;;
    *) sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
