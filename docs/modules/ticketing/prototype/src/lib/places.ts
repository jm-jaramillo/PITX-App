// Province and region of each Trip Scheduling destination, so a passenger looks for a trip
// by province first (Book a Trip). Trip Scheduling's list (trip-routes.json) has no province,
// so this is kept by hand. Names that could be more than one place were placed using the
// destination's Trip Scheduling gate (Gate 2 south, Gate 4 Bicol and beyond, Gate 5 north)
// and are marked "guess": confirm them with Ops.

export const REGIONS = ["Metro Manila", "North Luzon", "South Luzon", "Bicol", "MIMAROPA", "Visayas", "Mindanao", "Other"] as const;
export type Region = (typeof REGIONS)[number];

const PROVINCE_REGION: Record<string, Region> = {
  "Metro Manila": "Metro Manila",
  Abra: "North Luzon",
  Bataan: "North Luzon",
  Benguet: "North Luzon",
  Cagayan: "North Luzon",
  Ifugao: "North Luzon",
  "Ilocos Norte": "North Luzon",
  "Nueva Ecija": "North Luzon",
  Pampanga: "North Luzon",
  Pangasinan: "North Luzon",
  Zambales: "North Luzon",
  Batangas: "South Luzon",
  Cavite: "South Luzon",
  Laguna: "South Luzon",
  Quezon: "South Luzon",
  Albay: "Bicol",
  "Camarines Norte": "Bicol",
  "Camarines Sur": "Bicol",
  Catanduanes: "Bicol",
  Masbate: "Bicol",
  Sorsogon: "Bicol",
  Marinduque: "MIMAROPA",
  "Occidental Mindoro": "MIMAROPA",
  Palawan: "MIMAROPA",
  Bohol: "Visayas",
  Cebu: "Visayas",
  "Eastern Samar": "Visayas",
  Guimaras: "Visayas",
  Iloilo: "Visayas",
  Leyte: "Visayas",
  "Negros Occidental": "Visayas",
  "Northern Samar": "Visayas",
  Samar: "Visayas",
  "Southern Leyte": "Visayas",
  "Agusan del Norte": "Mindanao",
  "Davao del Norte": "Mindanao",
  "Davao del Sur": "Mindanao",
  "Dinagat Islands": "Mindanao",
  "Misamis Oriental": "Mindanao",
  "South Cotabato": "Mindanao",
};

const DESTINATION_PROVINCE: Record<string, string> = {
  ALABANG: "Metro Manila",
  ALFONSO: "Cavite",
  BAGAMANOC: "Catanduanes",
  "BAGUIO CITY": "Benguet",
  "BALANGA, BATAAN": "Bataan",
  BALATAN: "Camarines Sur",
  BALAYAN: "Batangas",
  "BANAUE, IFUGAO": "Ifugao",
  "BARAS, CATANDUANES": "Catanduanes",
  "BATANGAS CITY": "Batangas",
  "BATANGAS CITY (PIER)": "Batangas",
  "BATANGAS CITY PIER (BATANGAS) - PLAZA LAWTON (MANILA)": "Batangas",
  "BAUAN, BATANGAS": "Batangas",
  "BIÑAN, LAGUNA": "Laguna",
  "BOAC, MARINDUQUE": "Marinduque",
  "BORONGAN, E. SAMAR": "Eastern Samar",
  BUHI: "Camarines Sur",
  "BUHI NABUA": "Camarines Sur",
  BULAN: "Sorsogon",
  "BUTUAN CITY": "Agusan del Norte",
  "CAGAYAN DE ORO": "Misamis Oriental",
  CALATAGAN: "Batangas",
  CALAUAG: "Quezon",
  "CALBAYOG CITY": "Samar",
  CARAMOAN: "Camarines Sur",
  CATANDUANES: "Catanduanes",
  "CATARMAN, N. SAMAR": "Northern Samar",
  "CEBU CITY": "Cebu",
  "CLARK INTERNATIONAL AIRPORT": "Pampanga",
  "COTTA( LUCENA QUEZON)": "Quezon",
  DAET: "Camarines Norte",
  "DAGUPAN CITY": "Pangasinan",
  "DAVAO CITY": "Davao del Sur",
  "DONSOL, SORSOGON": "Sorsogon",
  GARCHITORENA: "Camarines Sur",
  "GENERAL SANTOS CITY": "South Cotabato",
  GUBAT: "Sorsogon",
  "GUIMARAS ISLAND": "Guimaras",
  GUINAYANGAN: "Quezon",
  "GUIUAN, E. SAMAR": "Eastern Samar",
  "ILO-ILO CITY": "Iloilo",
  "IRIGA CITY": "Camarines Sur",
  "JOSE PANGANIBAN": "Camarines Norte",
  LAGANGILANG: "Abra",
  LAGONOY: "Camarines Sur",
  "LAOAG CITY": "Ilocos Norte",
  "LEGAZPI CITY": "Albay",
  "LEMERY, BATANGAS": "Batangas",
  LILOAN: "Southern Leyte", // guess: Gate 4, the Liloan ferry port
  "LIPA CITY": "Batangas",
  "LUCENA CITY": "Quezon",
  "MAASIN CITY": "Southern Leyte",
  MAGALLANES: "Sorsogon", // guess: Gate 4
  "MANDAON, MASBATE": "Masbate",
  "MARAGONDON, CAVITE": "Cavite",
  "MARIVELES, BATAAN": "Bataan",
  MASBATE: "Masbate",
  "MASBATE CITY": "Masbate",
  MATNOG: "Sorsogon",
  MENDEZ: "Cavite",
  "NAGA CITY": "Camarines Sur",
  "NAGA, CAMARINES NORTE": "Camarines Norte",
  NASUGBU: "Batangas",
  "NEGROS OCCI.": "Negros Occidental",
  "OLONGAPO CITY": "Zambales",
  "ORAS, E. SAMAR": "Eastern Samar",
  "ORMOC CITY": "Leyte",
  "PACITA COMPLEX": "Laguna",
  PALAWAN: "Palawan",
  "PALOMPON, LEYTE": "Leyte",
  "PARACALE, CAMARINES NORTE": "Camarines Norte",
  PASACAO: "Camarines Sur",
  "PILAR, SORSOGON": "Sorsogon",
  "PIO DURAN": "Albay",
  "PLACER, MASBATE": "Masbate",
  PRESENTACION: "Camarines Sur",
  "PRIETO DIAZ, SORSOGON": "Sorsogon",
  "RAWIS, LAOANG": "Northern Samar",
  SABANG: "Camarines Sur", // guess: Gate 4, the Caramoan port
  "SAN ANDRES": "Quezon", // guess: no gate, listed with the Quezon towns
  "SAN CARLOS CITY": "Pangasinan",
  "SAN JOSE": "Batangas", // guess: no gate
  "SAN JOSE CITY, NUEVA ECIJA": "Nueva Ecija",
  "SAN JOSE, DINAGAT ISLANDS": "Dinagat Islands",
  "SAN JOSE, OCC. MINDORO": "Occidental Mindoro",
  "SAN JUAN, BATANGAS": "Batangas",
  SILAGO: "Southern Leyte",
  "SORSOGON CITY": "Sorsogon",
  "STA. ANA": "Cagayan",
  "STA. CRUZ": "Marinduque", // guess: no gate, listed with Boac
  "STA. CRUZ, LAGUNA": "Laguna",
  "STA. ELENA": "Camarines Norte",
  "STA. ROSA, LAGUNA": "Laguna",
  "TABACO CITY": "Albay",
  "TACLOBAN CITY": "Leyte",
  "TAGBILARAN, BOHOL": "Bohol",
  TAGKAWAYAN: "Quezon",
  "TAGUM CITY, DAVAO DEL NORTE": "Davao del Norte",
  TERNATE: "Cavite",
  TIWI: "Albay",
  "TUGUEGARAO CITY": "Cagayan",
  "VIGA, CATANDUANES": "Catanduanes",
  VIRAC: "Catanduanes",
};

/** The province of a destination, or "Other destinations" for one not on the list yet. */
export function provinceOf(destination: string): string {
  return DESTINATION_PROVINCE[destination.trim().toUpperCase()] ?? "Other destinations";
}

export function regionOf(province: string): Region {
  return PROVINCE_REGION[province] ?? "Other";
}

/** Every listed destination, for checks. */
export const LISTED_DESTINATIONS = Object.keys(DESTINATION_PROVINCE);

// Route groups on the Ticket Availability board (PIDS), as Ops groups the boards at the
// booths. Labazon is Laguna, Batangas and Quezon. Cavite and Metro Manila are not provincial
// ticketed routes, so they are left off the board (entry 34).
// North to south (entry 87): North Luzon, Labazon, Mindoro, Bicol, Visayas, Mindanao.
export const ROUTE_GROUPS = ["North Luzon", "Labazon", "Mindoro", "Bicol", "Visayas", "Mindanao", "Other"] as const;
export type RouteGroup = (typeof ROUTE_GROUPS)[number];

const REGION_GROUP: Record<Region, RouteGroup | null> = {
  Bicol: "Bicol",
  "South Luzon": "Labazon",
  "Metro Manila": null,
  MIMAROPA: "Mindoro",
  Visayas: "Visayas",
  Mindanao: "Mindanao",
  "North Luzon": "North Luzon",
  Other: "Other",
};

/** The board group of a destination: null when not provincial ticketed. Unlisted ones go to Other. */
const NOT_TICKETED = new Set(["Cavite", "Metro Manila"]);
/** The board group of a province (booth assignments by province, entry 42). */
export function routeGroupOfProvince(province: string): RouteGroup | null {
  return NOT_TICKETED.has(province) ? null : REGION_GROUP[regionOf(province)];
}

export function routeGroupOf(destination: string): RouteGroup | null {
  const province = provinceOf(destination);
  if (NOT_TICKETED.has(province)) return null;
  return REGION_GROUP[regionOf(province)];
}
