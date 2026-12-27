// Adapt the stock configuration for Emscripten builds without exception catching.
// Keep default FBW paths. The optional ground tug, hook and canopy aren't simulated.
export function flightXML(xml) {
  return xml
    .replace(/<system file="pushback"[^]*?<system file="hook"\/>/, '')
    .replace(
      /<switch name="(fcs\/(?:roll-rate-command-switch|pitch-scheduler-switch|canopy-trigger))">\s*<default value="([^"]+)"[^]*?<\/switch>/g,
      '<pure_gain name="$1"><input>$2</input><gain>1</gain></pure_gain>',
    )
}
