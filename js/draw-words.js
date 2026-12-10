// Braai Pictionary words: things you can draw with a finger in 60 seconds.
// Guessers type the word: close spellings count, and so do the other names in ALIASES.
export const WORDS = [
  // at the fire
  'Boerewors', 'Braai tongs', 'Steak', 'Lamb chop', 'Sosatie', 'Mielie', 'Potjie', 'Kettle braai', 'Fire', 'Coals',
  'Matches', 'Firewood', 'Braai grid', 'Chicken drumstick', 'Whole fish', 'Crayfish', 'Prawn', 'Braaibroodjie', 'Garlic bread', 'Gas bottle',
  'Fire lighter', 'Smoke', 'Apron', 'Chef\'s hat', 'Meat thermometer', 'Skewer', 'Spatula', 'Bread roll', 'Hot dog', 'Burger',
  'Ribs', 'Fire bucket', 'Bellows',
  // food & drink
  'Biltong', 'Pap', 'Rusk', 'Koeksister', 'Vetkoek', 'Melktert', 'Bunny chow', 'Potato salad', 'Watermelon', 'Pineapple',
  'Banana', 'Tomato', 'Onion', 'Chilli', 'Cheese', 'Egg', 'Ice cream cone', 'Pizza', 'Salt shaker', 'Cooldrink can',
  'Coffee mug', 'Teapot', 'Ice cubes', 'Cooler box', 'Lemon', 'Carrot', 'Pumpkin', 'Cupcake', 'Popcorn', 'Lollipop',
  // outdoors & weather
  'Sun', 'Moon', 'Stars', 'Rain cloud', 'Lightning', 'Rainbow', 'Wind', 'Umbrella', 'Tent', 'Camping chair',
  'Torch', 'Sunglasses', 'Sun hat', 'Beach', 'Swimming pool', 'Surfboard', 'Sandcastle', 'Mountain', 'Palm tree',
  'Tree', 'Flower', 'Snowman', 'Kite', 'Bicycle',
  // Mzansi
  'Table Mountain', 'Protea', 'Baobab', 'Springbok', 'Lion', 'Elephant', 'Giraffe', 'Zebra', 'Rhino', 'Penguin',
  'Whale', 'Shark', 'Hadeda', 'Ostrich', 'Tortoise', 'Bakkie', 'Taxi', 'Traffic light', 'Vuvuzela', 'Rugby ball',
  'Cricket bat', 'Soccer ball', 'Trophy', 'Flag', 'Guitar', 'Drum', 'Dog', 'Cat', 'Snake', 'Spider',
];

// Other names that also count as a right guess (lower case).
export const ALIASES = {
  'Boerewors': ['wors', 'boerie', 'sausage'], 'Braai tongs': ['tongs', 'tong'], 'Steak': ['t-bone', 'tbone', 'rump'],
  'Lamb chop': ['chop', 'chops', 'lamb'], 'Sosatie': ['kebab', 'kebabs'], 'Mielie': ['mealie', 'mielies', 'corn', 'mealies'],
  'Potjie': ['potjiekos', 'pot', 'potjie pot'], 'Kettle braai': ['weber', 'kettle'], 'Fire': ['flame', 'flames'],
  'Coals': ['coal', 'charcoal', 'kole'], 'Matches': ['match', 'matchbox'], 'Firewood': ['wood', 'logs', 'log', 'hout'],
  'Braai grid': ['grid', 'grill', 'braai grill', 'rooster'], 'Chicken drumstick': ['drumstick', 'chicken leg', 'chicken'],
  'Whole fish': ['fish'], 'Crayfish': ['kreef', 'lobster'], 'Prawn': ['shrimp', 'prawns'],
  'Braaibroodjie': ['braai broodjie', 'toastie', 'toasted sandwich', 'sandwich'], 'Garlic bread': ['garlic loaf'],
  'Gas bottle': ['gas cylinder', 'gas tank', 'gas'], 'Fire lighter': ['firelighters', 'firelighter'], 'Chef\'s hat': ['chef hat', 'chefs hat'],
  'Meat thermometer': ['thermometer'], 'Bread roll': ['roll', 'bun'], 'Hot dog': ['hotdog', 'boerie roll'], 'Burger': ['hamburger'],
  'Ribs': ['rib', 'ribbetjie', 'ribbetjies', 'spare ribs'], 'Fire bucket': ['bucket'], 'Bellows': ['blower'],
  'Pap': ['mieliepap', 'porridge', 'phutu'], 'Rusk': ['rusks', 'beskuit'], 'Koeksister': ['koeksisters'], 'Bunny chow': ['bunny'],
  'Ice cream cone': ['ice cream', 'icecream', 'cone'], 'Salt shaker': ['salt'], 'Cooldrink can': ['can', 'cooldrink', 'soda', 'coke', 'cool drink'],
  'Coffee mug': ['mug', 'coffee', 'cup', 'coffee cup'], 'Ice cubes': ['ice', 'ice cube'], 'Cooler box': ['cooler', 'cooler bag', 'cooler box'],
  'Chilli': ['chili', 'pepper'], 'Rain cloud': ['cloud', 'rain', 'raincloud'], 'Lightning': ['thunder', 'storm', 'lightning bolt'],
  'Camping chair': ['chair'], 'Torch': ['flashlight'], 'Sunglasses': ['shades', 'glasses'], 'Sun hat': ['hat'],
  'Swimming pool': ['pool'], 'Palm tree': ['palm'], 'Table Mountain': ['tafelberg'], 'Springbok': ['bok', 'buck'],
  'Rhino': ['rhinoceros'], 'Hadeda': ['ibis'], 'Bakkie': ['pickup', 'pick-up', 'ute', 'truck'], 'Taxi': ['minibus', 'kombi'],
  'Traffic light': ['robot', 'traffic lights'], 'Rugby ball': ['rugby'], 'Cricket bat': ['bat', 'cricket'],
  'Soccer ball': ['football', 'soccer', 'ball'], 'Flag': ['sa flag'], 'Stars': ['star'], 'Bicycle': ['bike'],
};
