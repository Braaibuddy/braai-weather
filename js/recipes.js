// Braai recipe book: what to buy for the food people pick or type in.
// BUTTONS: the shopping list for the old food buttons (still used for braais saved with them).
// DISHES: dishes people type under "Type ingredients". Each has names it's known by (any spelling,
// spaces and capitals don't matter) and what to buy. Add new dishes at the bottom; the longest
// matching name wins, so "netvet burger" beats "burger".

export const BUTTONS = {
  meat: {
    wors: ['Boerewors'],
    chops: ['Lamb chops', 'Braai salt'],
    steak: ['Steak', 'Steak basting'],
    chicken: ['Chicken pieces', 'Chicken basting'],
    ribs: ['Pork ribs', 'Sticky rib basting'],
    sosaties: ['Sosaties'],
    fish: ['Fish (snoek or yellowtail)', 'Lemon', 'Butter', 'Garlic'],
  },
  sides: {
    pap: ['Maize meal', 'Tomato & onion relish'],
    chakalaka: ['Chakalaka'],
    broodjies: ['White bread', 'Cheddar cheese', 'Tomato', 'Onion', 'Chutney', 'Butter'],
    potsalad: ['Potatoes', 'Eggs', 'Mayonnaise', 'Spring onions'],
    salad: ['Lettuce', 'Tomato', 'Cucumber', 'Feta', 'Salad dressing'],
    garlic: ['Garlic bread'],
    mielies: ['Mielies', 'Butter'],
    squash: ['Butternut', 'Butter', 'Cinnamon'],
    veg: ['Veg for roasting', 'Olive oil'],
  },
  starters: {
    biltong: ['Biltong', 'Droëwors'],
    chips: ['Chips', 'Dip'],
    cheese: ['Cheese', 'Crackers', 'Preserves'],
    mushrooms: ['Brown mushrooms', 'Garlic butter'],
    prawns: ['Prawns', 'Garlic butter', 'Lemon'],
  },
};

const DISHES = [
  // On the fire
  [['netvet burger', 'netvet hamburger', 'caul fat burger', 'netvet frikkadel', 'frikkadel in netvet', 'netvet patty', 'netvet'], ['Beef mince', 'Pork mince', 'Netvet (caul fat)', 'Onion', 'Garlic', 'Egg', 'Breadcrumbs', 'Burger rolls', 'Cheese slices', 'Tomato & lettuce']],
  [['chicken burger'], ['Chicken fillets', 'Burger rolls', 'Lettuce', 'Mayonnaise']],
  [['chicken fillet', 'chicken breast'], ['Chicken breasts', 'Chicken basting']],
  [['burger', 'hamburger', 'beef patty', 'patties'], ['Burger patties', 'Burger rolls', 'Cheese slices', 'Tomato', 'Lettuce', 'Onion', 'Burger sauce']],
  [['stuffed fillet', 'gevulde filet', 'gevulde fillet', 'stuffed beef fillet'], ['Beef fillet', 'Feta', 'Spinach', 'Mushrooms', 'Bacon', 'Garlic', "Butcher's string"]],
  [['fillet', 'filet'], ['Beef fillet', 'Braai salt', 'Butter']],
  [['tomahawk'], ['Tomahawk steak', 'Coarse salt', 'Butter', 'Garlic', 'Rosemary']],
  [['potjie', 'potjiekos'], ['Stewing meat (lamb or beef)', 'Onions', 'Potatoes', 'Carrots', 'Baby marrows', 'Mushrooms', 'Stock', 'Potjie spice']],
  [['lamb rib', 'skaapribbetjie', 'lamb ribbetjie', 'ribbetjie'], ['Lamb ribs', 'Braai salt', 'Lemon']],
  [['pork rib', 'spare rib', 'sticky rib', 'varkribbetjie'], ['Pork ribs', 'Sticky rib basting']],
  [['short rib'], ['Beef short ribs', 'Basting']],
  [['pork belly', 'varkpens'], ['Pork belly', 'Coarse salt', 'Apple sauce']],
  [['pork chop', 'varktjop'], ['Pork chops', 'Braai salt']],
  [['pork neck', 'varknek'], ['Pork neck steaks', 'Basting']],
  [['pulled pork'], ['Pork shoulder', 'Rub', 'BBQ sauce', 'Rolls', 'Coleslaw']],
  [['brisket'], ['Brisket', 'Rub', 'Smoking wood chips']],
  [['leg of lamb', 'lamb leg', 'skaapboud', 'deboned leg', 'butterflied lamb'], ['Deboned leg of lamb', 'Garlic', 'Rosemary', 'Lemon']],
  [['lamb chop', 'skaaptjop', 'tjoppie'], ['Lamb chops', 'Braai salt']],
  [['spatchcock', 'flattie', 'flatty', 'butterflied chicken', 'whole chicken'], ['Whole chicken (butterflied)', 'Chicken basting', 'Lemon']],
  [['peri peri chicken', 'periperi chicken', 'piri piri', 'peri peri'], ['Chicken', 'Peri-peri sauce', 'Lemon']],
  [['chicken wing', 'wings', 'vlerkie'], ['Chicken wings', 'Sticky basting']],
  [['chicken kebab', 'chicken sosatie', 'chicken skewer'], ['Chicken breasts', 'Peppers', 'Onion', 'Skewers', 'Marinade']],
  [['kebab', 'skewer', 'espetada'], ['Meat cubes', 'Peppers', 'Onion', 'Skewers', 'Marinade']],
  [['boerie roll', 'boerewors roll', 'wors roll', 'hotdog', 'hot dog'], ['Boerewors', 'Hotdog rolls', 'Tomato & onion relish', 'Mustard']],
  [['kudu', 'venison', 'wildsvleis', 'springbok', 'blesbok', 'eland'], ['Venison', 'Bacon', 'Braai salt']],
  [['snoek', 'gesmoorde snoek'], ['Snoek', 'Apricot jam', 'Butter', 'Garlic', 'Lemon']],
  [['yellowtail', 'geelstert'], ['Yellowtail', 'Butter', 'Garlic', 'Lemon']],
  [['crayfish', 'kreef', 'lobster'], ['Crayfish', 'Garlic butter', 'Lemon']],
  [['calamari', 'squid'], ['Calamari', 'Garlic butter', 'Lemon']],
  [['chicken liver', 'peri peri liver', 'livers'], ['Chicken livers', 'Onion', 'Peri-peri sauce', 'Cream', 'Bread rolls']],
  [['mussel'], ['Mussels', 'Garlic', 'Cream', 'White wine']],
  [['halloumi'], ['Halloumi', 'Lemon']],
  // Sides
  [['roosterkoek', 'roosterbrood'], ['Cake flour', 'Instant yeast', 'Sugar', 'Salt', 'Butter', 'Jam', 'Cheese']],
  [['potbrood', 'pot bread', 'potbread'], ['Bread flour', 'Instant yeast', 'Salt', 'Sugar', 'Butter']],
  [['braaibroodjie', 'toasted sandwich', 'braai broodjie'], ['White bread', 'Cheddar cheese', 'Tomato', 'Onion', 'Chutney', 'Butter']],
  [['stywe pap', 'krummelpap', 'phutu', 'pap en sous', 'pap and sous', 'slap pap', 'mieliepap'], ['Maize meal', 'Tomato & onion relish']],
  [['coleslaw', 'slaw'], ['Cabbage', 'Carrots', 'Mayonnaise']],
  [['greek salad'], ['Lettuce', 'Tomato', 'Cucumber', 'Feta', 'Olives', 'Red onion']],
  [['pasta salad'], ['Pasta', 'Mayonnaise', 'Peppers', 'Sweetcorn', 'Ham']],
  [['beetroot'], ['Beetroot', 'Onion', 'Vinegar']],
  [['three bean', 'bean salad'], ['Three bean salad']],
  [['baked potato', 'jacket potato', 'foil potato', 'potatoes in foil', 'aartappels in foelie'], ['Potatoes', 'Foil', 'Butter', 'Sour cream', 'Chives']],
  [['sweet potato', 'patat'], ['Sweet potatoes', 'Butter', 'Cinnamon']],
  [['gem squash', 'gemsquash'], ['Gem squash', 'Butter', 'Cheese']],
  [['mushroom sauce'], ['Mushrooms', 'Cream', 'Garlic']],
  [['monkey gland', 'monkeygland'], ['Onion', 'Tomato sauce', 'Chutney', 'Worcestershire sauce']],
  [['pepper sauce', 'peppercorn sauce'], ['Cream', 'Green peppercorns', 'Brandy']],
  // Starters & after
  [['nacho'], ['Corn chips', 'Cheese', 'Salsa', 'Guacamole', 'Sour cream']],
  [['samoosa', 'samosa'], ['Samoosas']],
  [['spring roll'], ['Spring rolls']],
  [['jalapeno popper', 'popper'], ['Jalapeños', 'Cream cheese', 'Bacon']],
  [['olive', 'antipasto', 'charcuterie'], ['Olives', 'Salami', 'Cheese', 'Crackers']],
  [['smores', 'marshmallow'], ['Marshmallows', 'Tennis biscuits', 'Chocolate']],
  [['braaied banana', 'banana'], ['Bananas', 'Chocolate', 'Ice cream']],
  // Everyday basics (what the old food buttons covered)
  [['boerewors', 'wors'], ['Boerewors']],
  [['chop', 'tjop'], ['Lamb chops', 'Braai salt']],
  [['steak', 'rump', 'sirloin', 'ribeye', 'rib eye', 't-bone', 'tbone', 'picanha'], ['Steak', 'Steak basting']],
  [['kudu steak', 'venison steak', 'springbok steak'], ['Venison steaks', 'Bacon', 'Braai salt']],
  [['chicken', 'hoender'], ['Chicken pieces', 'Chicken basting']],
  [['ribs', 'ribbetjies'], ['Pork ribs', 'Sticky rib basting']],
  [['sosatie'], ['Sosaties']],
  [['fish', 'vis'], ['Fish (snoek or yellowtail)', 'Lemon', 'Butter', 'Garlic']],
  [['pap'], ['Maize meal', 'Tomato & onion relish']],
  [['chakalaka'], ['Chakalaka']],
  [['potato salad', 'aartappelslaai'], ['Potatoes', 'Eggs', 'Mayonnaise', 'Spring onions']],
  [['green salad', 'salad', 'slaai'], ['Lettuce', 'Tomato', 'Cucumber', 'Feta', 'Salad dressing']],
  [['garlic bread', 'knoffelbrood'], ['Garlic bread']],
  [['mielie', 'corn on the cob', 'sweetcorn'], ['Mielies', 'Butter']],
  [['butternut'], ['Butternut', 'Butter', 'Cinnamon']],
  [['roast veg', 'roasted veg', 'vegetables', 'veggies'], ['Veg for roasting', 'Olive oil']],
  [['biltong', 'droewors', 'droëwors'], ['Biltong', 'Droëwors']],
  [['chips and dip', 'chips & dip', 'chips', 'crisps'], ['Chips', 'Dip']],
  [['cheese board', 'cheeseboard', 'kaasbord'], ['Cheese', 'Crackers', 'Preserves']],
  [['mushroom', 'sampioen'], ['Brown mushrooms', 'Garlic butter']],
  [['prawn', 'garnale'], ['Prawns', 'Garlic butter', 'Lemon']],
];

// "Net vet Hamburgers!" -> "netvethamburgers"
const squash = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
const INDEX = DISHES.flatMap(([names, buy]) => names.map((n) => [squash(n), buy])).sort((a, b) => b[0].length - a[0].length);

// What to buy for a typed dish, or null if the recipe book doesn't know it.
export function ingredientsFor(text) {
  const t = squash(text);
  if (t.length < 3) return null;
  const hit = INDEX.find(([n]) => t.includes(n));
  return hit ? hit[1] : null;
}
