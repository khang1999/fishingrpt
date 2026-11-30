// CloudFront Function (cloudfront-js-2.0), viewer request for /api/*.
// Maps /api/v1/locations/<id>/<dataset> to the API's own path, and answers anything else
// at the edge, so a flood of made-up URLs never reaches Lambda or the data providers.
// Query strings are not part of the cache key and are not forwarded (see the cache
// policy), so ?x=1 cannot be used to bypass the cache either.
var ALLOWED = /^\/v1\/locations\/[a-z0-9-]+(\/(tides|astronomy|weather|water))?$/;

function handler(event) {
  var request = event.request;
  var path = request.uri.indexOf("/api/") === 0 ? request.uri.substring(4) : "";

  if (!ALLOWED.test(path)) {
    return {
      statusCode: 404,
      statusDescription: "Not Found",
      headers: {
        "content-type": { value: "application/json" },
        "cache-control": { value: "public, max-age=3600" },
      },
      body: '{"detail":"Not found"}',
    };
  }

  request.uri = path;
  return request;
}
