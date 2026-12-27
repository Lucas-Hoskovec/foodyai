/**
 * Food vs non-food filtering for scanned receipts.
 *
 * The text model marks every parsed receipt line with an `isFood` flag. This
 * module turns that into a small, reusable classifier: it trusts an explicit
 * `isFood: false` from the model and adds a deterministic keyword safety net
 * for common non-food products (household, cleaning, personal care, paper
 * goods, pet supplies, medicine, tools…) in all six app languages.
 *
 * Anything not clearly non-food is kept, so unusual or foreign foods are never
 * silently dropped.
 */

export interface FoodCandidate {
  name: string
  /** Set by the model: true = edible food/drink for people, false = not food. */
  isFood?: boolean
}

/** Remove accents, lowercase, and turn punctuation/hyphens into spaces. */
function normalizeName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/**
 * Whole-word/phrase terms that are never food. Keep entries specific: generic
 * words like "paper", "wrap", "roll", "bar", "cream", "spray" or "flowers"
 * are intentionally avoided because they also appear in food names
 * ("rice paper", "tortilla wrap", "spring roll", "ice cream"…).
 */
const NON_FOOD_TERMS: string[] = [
  // Personal care & hygiene
  'soap', 'bar soap', 'hand soap', 'dish soap', 'body wash', 'shower gel', 'shampoo', 'shampooing',
  'conditioner', 'hair conditioner', 'toothpaste', 'toothbrush', 'mouthwash', 'dental floss', 'floss',
  'deodorant', 'antiperspirant', 'shaving cream', 'shaving foam', 'razor', 'razors', 'razor blades',
  'lotion', 'body lotion', 'hand cream', 'face cream', 'body butter', 'sunscreen', 'sunblock',
  'perfume', 'cologne', 'eau de toilette', 'makeup', 'lipstick', 'lip gloss', 'lip balm', 'mascara',
  'eyeliner', 'nail polish', 'nail polish remover', 'cotton pads', 'cotton balls', 'cotton swabs',
  'q tips', 'tampons', 'sanitary pads', 'panty liners', 'feminine pads', 'diapers', 'nappies',
  'baby wipes', 'wet wipes', 'cleaning wipes', 'wipes', 'cotton buds', 'face mask', 'surgical mask',
  'face masks', 'condoms', 'pregnancy test', 'thermometer',

  // Paper goods & disposable tableware
  'toilet paper', 'toilet roll', 'paper towels', 'paper towel', 'kitchen roll', 'kitchen towel',
  'facial tissues', 'tissues', 'paper napkins', 'paper plates', 'paper cups', 'paper bowls',
  'plastic cups', 'plastic plates', 'plastic cutlery', 'plastic straws', 'drinking straws',
  'toothpicks', 'skewers', 'aluminum foil', 'aluminium foil', 'foil', 'plastic wrap', 'cling film',
  'parchment paper', 'baking paper', 'wax paper', 'ziploc', 'zip lock bags', 'zip top bags',
  'sandwich bags', 'freezer bags', 'garbage bags', 'trash bags', 'bin bags', 'rubbish bags',
  'ice packs', 'hot water bottle', 'rubber gloves', 'gardening gloves', 'work gloves',

  // Cleaning & household
  'detergent', 'laundry detergent', 'washing powder', 'fabric softener', 'bleach', 'disinfectant',
  'sanitizer', 'hand sanitizer', 'surface cleaner', 'cleaner', 'cleaning spray', 'degreaser',
  'dishwashing liquid', 'dishwashing tablets', 'dishwasher tablets', 'dishwasher salt',
  'rinse aid', 'sponges', 'kitchen sponge', 'cleaning sponge', 'scouring pad', 'mop', 'broom', 'duster', 'dustpan', 'bucket',
  'air freshener', 'deodorizer', 'insecticide', 'pesticide', 'insect repellent', 'mosquito repellent',
  'mothballs', 'fly swatter', 'mouse trap', 'rat poison', 'rodenticide', 'candle', 'candles',
  'matches', 'lighter', 'lighter fluid', 'charcoal', 'firelighters', 'fire starters',
  'batteries', 'battery', 'light bulb', 'lightbulb',
  'kitchen towel', 'dish towel', 'tea towel', 'dishcloth', 'cloth', 'towels', 'towel',

  // Pet supplies
  'pet food', 'dog food', 'cat food', 'bird food', 'bird seed', 'fish food', 'aquarium food',
  'dog treats', 'cat treats', 'pet treats', 'cat litter', 'litter', 'pet shampoo', 'dog toy',
  'cat toy', 'chew toy', 'leash', 'dog collar', 'cat collar', 'bird feeder', 'aquarium',
  'potted plant', 'houseplant', 'houseplants', 'plant pot', 'potting soil', 'fertilizer',
  'plant food', 'cut flowers', 'bouquet',

  // Health
  'vitamins', 'multivitamins', 'supplements', 'medicine', 'medication', 'painkiller',
  'pain killers', 'pain reliever', 'ibuprofen', 'paracetamol', 'acetaminophen', 'aspirin',
  'cough syrup', 'cold medicine', 'antacid', 'antihistamine', 'bandage', 'bandages', 'band aid',
  'band aids', 'first aid', 'syringe',
  'cigarettes', 'tobacco', 'rolling papers', 'vape', 'e liquid',

  // Home, clothing, tech, hardware, automotive
  'glue', 'super glue', 'tape', 'adhesive tape', 'scissors', 'pens', 'pencils', 'notebook',
  'notepad', 'newspaper', 'magazine', 'greeting card', 'wrapping paper', 'gift bag', 'gift wrap',
  'balloons', 'toys', 'toy', 'board game', 'puzzle', 'nails',
  'bedding', 'pillow', 'pillowcase', 'blanket', 'socks', 'underwear', 'boxers',
  'briefs', 'shirt', 't shirt', 'pants', 'trousers', 'jeans', 'shoes', 'sneakers', 'boots',
  'clothing', 'clothes', 'umbrella', 'sunglasses', 'watch', 'jewelry', 'phone case', 'charger',
  'charging cable', 'cable', 'headphones', 'earphones', 'speaker', 'usb', 'sd card', 'sim card',
  'motor oil', 'engine oil', 'antifreeze', 'coolant', 'windshield washer', 'car wash', 'car wax',
  'car shampoo', 'paint', 'paint brush', 'sandpaper', 'screws', 'hammer', 'wrench', 'screwdriver',
  'drill', 'tools', 'extension cord', 'fuse', 'plug', 'socket', 'propane', 'butane', 'gasoline',
  'petrol', 'diesel', 'fuel', 'briquettes',

  // German
  'waschmittel', 'waschpulver', 'weichspüler', 'spülmittel', 'zahnpasta', 'zahnbürste', 'duschgel',
  'seife', 'handseife', 'flüssigseife', 'toilettenpapier', 'küchenrolle', 'küchentuch',
  'taschentücher', 'windeln', 'kleidung', 'putzmittel', 'putztuch', 'spülmaschinentabs',
  'klarspüler', 'entkalker', 'rohrreiniger', 'insektenspray', 'lufterfrischer', 'rasierer',
  'rasierklingen', 'handcreme', 'sonnencreme', 'batterien', 'glühbirne', 'kerzen', 'streichhölzer',
  'haustierfutter', 'katzenfutter', 'hundefutter', 'katzenstreu', 'vitamine', 'schmerzmittel',
  'pflaster', 'dünger', 'blumen', 'backpapier', 'alufolie', 'frischhaltefolie', 'müllbeutel',
  'müllsäcke', 'schwamm', 'spülschwamm', 'scheuermilch', 'fliesenreiniger', 'essigreiniger',

  // French
  'lessive', 'savon', 'dentifrice', 'papier toilette', 'papier hygiénique', 'essuie tout',
  'mouchoirs en papier', 'lingettes', 'shampooing', 'gel douche', 'nettoyant', 'liquide vaisselle',
  'adoucissant', 'éponges', 'bougies', 'piles', 'produit ménager', 'sacs poubelle',
  'film alimentaire', 'papier aluminium', 'insecticide', 'engrais', 'litière', 'lessive liquide',
  'tablettes lave vaisselle', 'lave vaisselle', 'baume à lèvres', 'déodorant', 'rasoir',

  // Spanish
  'detergente', 'jabón', 'pasta de dientes', 'papel higiénico', 'papel de cocina', 'servilletas de papel',
  'pañales', 'toallitas', 'limpiador', 'lejía', 'suavizante', 'lavavajillas', 'pilas', 'bombillas',
  'velas', 'cepillo de dientes', 'champú', 'bolsas de basura', 'film transparente',
  'papel de aluminio', 'insecticida', 'fertilizante', 'pienso', 'arena para gatos', 'pañuelos de papel',
  'toallas de papel', 'placas de vitroceramica', 'pastillas lavavajillas',

  // Italian
  'detersivo', 'sapone', 'dentifricio', 'carta igienica', 'fazzoletti di carta', 'pannolini',
  'salviettine', 'ammorbidente', 'candeggina', 'sgrassatore', 'detersivo piatti',
  'detersivo lavatrice', 'pile', 'lampadine', 'candele', 'spazzolino', 'shampoo', 'lettiera',
  'sacchi spazzatura', 'pellicola trasparente', 'carta stagnola', 'insetticida', 'concime',
  'carta da cucina', 'pastiglie lavastoviglie', 'deodorante', 'rasoio',

  // Czech
  'prací prášek', 'prášek na praní', 'mýdlo', 'zubní pasta', 'toaletní papír', 'papírové kapesníky',
  'pleny', 'vlhčené ubrousky', 'aviváž', 'čisticí', 'sůl do myčky', 'tablety do myčky',
  'gel na nádobí', 'houbička na nádobí', 'mycí houba', 'svíčka', 'svíčky', 'baterie', 'žárovka',
  'krmivo', 'stelivo', 'vitamíny', 'léky', 'obvaz', 'náplast', 'hnojivo', 'květiny', 'svíčky',
  'sáčky na odpad', 'odpadkové pytle', 'potravinová fólie', 'alobal', 'pečicí papír',
  'papírové utěrky', 'insekticid', 'osvěžovač vzduchu', 'prací gel', 'suché šampony',
]

const NON_FOOD_PATTERN = new RegExp(
  `(?:^|\\s)(?:${NON_FOOD_TERMS.map((term) => normalizeName(term))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'))
    .join('|')})(?=\\s|$)`,
)

/** True when the name matches a known non-food product keyword. */
export function isNonFoodName(name: string): boolean {
  const normalized = normalizeName(name)
  if (!normalized) return false
  return NON_FOOD_PATTERN.test(normalized)
}

/**
 * Decide whether a scanned receipt line is food.
 * - Model says `isFood: false` → reject.
 * - Name matches a known non-food keyword → reject.
 * - Otherwise keep (covers unusual foods when the model flag is true/missing).
 */
export function isFoodItem(item: FoodCandidate): boolean {
  if (item.isFood === false) return false
  return !isNonFoodName(item.name)
}

/** Keep only food items from a list of scanned receipt lines. */
export function filterFoodItems<T extends FoodCandidate>(items: T[]): T[] {
  return items.filter(isFoodItem)
}
