// Bundled original city packs. Art is decorative and never supplies hitboxes.
export const JOURNEY_CITIES = Object.freeze([
  Object.freeze({id:"sat", name:"San Antonio", region:"Texas", anchor:"Tower of the Americas · River Walk", palette:["#263952","#87655e"], destination:"Downtown vista"}),
  Object.freeze({id:"sea", name:"Seattle", region:"Washington", anchor:"Space Needle · mountain horizon", palette:["#263c54","#5d7c90"], destination:"Puget Sound vista"}),
]);
export function getJourneyCity(route) {
  return JOURNEY_CITIES.find(c=>c.name===route?.region) ?? JOURNEY_CITIES[0];
}
