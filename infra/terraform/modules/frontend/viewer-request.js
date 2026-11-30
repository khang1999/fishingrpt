// CloudFront Function (cloudfront-js-2.0), viewer request.
// S3 behind OAC has no directory index, and the static export uses trailing slashes,
// so /about/ is stored as about/index.html and /about must redirect to /about/.
function handler(event) {
  var request = event.request;
  var uri = request.uri;

  if (uri.endsWith("/")) {
    request.uri = uri + "index.html";
    return request;
  }

  var lastSegment = uri.substring(uri.lastIndexOf("/") + 1);
  if (lastSegment.indexOf(".") !== -1) {
    return request;
  }

  return {
    statusCode: 301,
    statusDescription: "Moved Permanently",
    headers: { location: { value: uri + "/" + queryString(request.querystring) } },
  };
}

function queryString(querystring) {
  var parts = [];
  Object.keys(querystring).forEach(function (key) {
    var entry = querystring[key];
    var values = entry.multiValue ? entry.multiValue : [entry];
    values.forEach(function (v) {
      parts.push(v.value === "" ? key : key + "=" + v.value);
    });
  });
  return parts.length ? "?" + parts.join("&") : "";
}
