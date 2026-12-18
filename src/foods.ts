import type { Food } from './types';

// Typical values per 100 g (or 100 ml for drinks). Approximate; packaged products vary — use online search or a barcode for exact labels.
type Row = [string, number, number, number, number, string, ('ml')?];
const ROWS: Row[] = [
  // Breakfast & grains
  ['Porridge oats, dry', 375, 11, 60, 8, '40 g portion=40'], ['Granola', 450, 9, 64, 17, '45 g bowl=45'],
  ['Cornflakes', 378, 7, 84, 0.9, '30 g bowl=30'], ['Weetabix', 362, 12, 69, 2, '1 biscuit=19;2 biscuits=38'],
  ['Wholemeal bread', 247, 10, 42, 3.4, '1 slice=40'], ['White bread', 265, 9, 49, 3.2, '1 slice=40'],
  ['Sourdough bread', 260, 9, 51, 1.5, '1 slice=50'], ['Bagel, plain', 257, 10, 50, 1.6, '1 bagel=85'],
  ['Croissant', 406, 8, 45, 21, '1 croissant=60'], ['Tortilla wrap', 300, 8, 50, 7, '1 wrap=62'],
  ['Pasta, dry', 356, 12.5, 72, 1.5, '75 g portion=75'], ['Pasta, cooked', 158, 5.8, 31, 0.9, '1 portion=180'],
  ['White rice, cooked', 130, 2.7, 28, 0.3, '1 portion=180'], ['Brown rice, cooked', 123, 2.7, 26, 1, '1 portion=180'],
  ['Basmati rice, dry', 350, 8, 78, 0.6, '75 g portion=75'], ['Quinoa, cooked', 120, 4.4, 21, 1.9, '1 portion=150'],
  ['Couscous, cooked', 112, 3.8, 23, 0.2, '1 portion=150'], ['Noodles, egg, cooked', 138, 4.5, 25, 2.1, '1 portion=180'],
  ['Potato, boiled', 77, 2, 17, 0.1, '1 medium=170'], ['Jacket potato, baked', 93, 2.5, 21, 0.1, '1 medium=200'],
  ['Sweet potato, baked', 90, 2, 21, 0.2, '1 medium=150'], ['Oven chips', 160, 2.8, 26, 4.5, '1 portion=150'],
  // Protein
  ['Chicken breast, cooked', 165, 31, 0, 3.6, '1 breast=150'], ['Chicken thigh, cooked', 209, 26, 0, 11, '1 thigh=90'],
  ['Turkey mince, cooked', 190, 27, 0, 9, '1 portion=125'], ['Beef mince 5% fat, cooked', 175, 27, 0, 7.5, '1 portion=125'],
  ['Beef mince 20% fat, cooked', 270, 26, 0, 18, '1 portion=125'], ['Sirloin steak, grilled', 206, 29, 0, 9.5, '1 steak=200'],
  ['Pork loin, cooked', 198, 29, 0, 8.5, '1 chop=150'], ['Bacon, grilled', 287, 24, 0, 21, '1 rasher=25'],
  ['Ham, sliced', 110, 19, 1.5, 3, '1 slice=25'], ['Pork sausage, grilled', 290, 14, 9, 22, '1 sausage=45'],
  ['Salmon fillet, baked', 208, 22, 0, 13, '1 fillet=120'], ['Smoked salmon', 117, 18, 0, 4.3, '1 pack=100'],
  ['Cod, baked', 105, 23, 0, 0.9, '1 fillet=140'], ['Tuna, tinned in water', 109, 25, 0, 0.8, '1 tin drained=112'],
  ['Prawns, cooked', 99, 24, 0, 0.3, '1 portion=100'], ['Egg, boiled', 143, 13, 1, 9.5, '1 large egg=60'],
  ['Egg, fried', 196, 14, 0.8, 15, '1 large egg=60'], ['Tofu, firm', 144, 15, 2, 8.7, '1 portion=100'],
  ['Lentils, cooked', 116, 9, 20, 0.4, '1 portion=150'], ['Chickpeas, tinned, drained', 139, 7, 20, 2.6, '1/2 tin=120'],
  ['Baked beans', 78, 4.7, 12.5, 0.4, '1/2 tin=207'], ['Black beans, cooked', 132, 8.9, 24, 0.5, '1 portion=130'],
  ['Whey protein powder', 390, 78, 7, 6, '1 scoop=30'], ['Protein bar', 360, 32, 35, 11, '1 bar=60'],
  // Dairy
  ['Semi-skimmed milk', 47, 3.5, 4.8, 1.7, '1 glass=250;Splash=30', 'ml'], ['Whole milk', 64, 3.4, 4.7, 3.6, '1 glass=250;Splash=30', 'ml'],
  ['Oat milk', 46, 1, 6.6, 1.5, '1 glass=250;Splash=30', 'ml'], ['Greek yoghurt, 0% fat', 57, 10, 3.6, 0.2, '1 pot=170;1 bowl=200'],
  ['Greek yoghurt, full fat', 97, 9, 4, 5, '1 bowl=150'], ['Skyr', 63, 11, 4, 0.2, '1 pot=150'],
  ['Cottage cheese', 98, 11, 3.4, 4.3, '1/2 tub=150'], ['Cheddar cheese', 416, 25, 0.1, 35, '1 slice=25;Grated handful=30'],
  ['Mozzarella', 254, 19, 1, 19, '1/2 ball=62'], ['Feta', 265, 14, 1.5, 21, '1 portion=30'],
  ['Butter', 717, 0.6, 0.6, 81, '1 tsp=5;Thin spread=7'], ['Ice cream, vanilla', 200, 3.5, 24, 10, '1 scoop=60'],
  // Fruit & veg
  ['Banana', 89, 1.1, 23, 0.3, '1 medium=118'], ['Apple', 52, 0.3, 14, 0.2, '1 medium=180'],
  ['Orange', 47, 0.9, 12, 0.1, '1 medium=150'], ['Blueberries', 57, 0.7, 14, 0.3, '1 handful=80'],
  ['Strawberries', 32, 0.7, 7.7, 0.3, '1 handful=80'], ['Grapes', 69, 0.7, 18, 0.2, '1 handful=80'],
  ['Avocado', 160, 2, 8.5, 15, '1/2 avocado=75'], ['Mixed berries, frozen', 45, 1, 9, 0.3, '1 portion=80'],
  ['Broccoli', 34, 2.8, 7, 0.4, '1 portion=80'], ['Spinach', 23, 2.9, 3.6, 0.4, '1 handful=30'],
  ['Carrot', 41, 0.9, 10, 0.2, '1 medium=60'], ['Tomato', 18, 0.9, 3.9, 0.2, '1 medium=85'],
  ['Cucumber', 15, 0.7, 3.6, 0.1, '1/4 cucumber=75'], ['Peppers', 26, 1, 6, 0.3, '1 pepper=150'],
  ['Mixed salad leaves', 17, 1.3, 3, 0.2, '1 bowl=50'], ['Peas, frozen', 81, 5.4, 14, 0.4, '1 portion=80'],
  ['Sweetcorn', 86, 3.3, 19, 1.4, '1 portion=80'], ['Onion', 40, 1.1, 9, 0.1, '1 medium=110'],
  ['Mushrooms', 22, 3.1, 3.3, 0.3, '1 portion=80'],
  // Snacks & spreads
  ['Almonds', 579, 21, 22, 50, '1 handful=30'], ['Peanuts, roasted', 585, 25, 16, 50, '1 handful=30'],
  ['Peanut butter', 588, 25, 20, 50, '1 tbsp=16'], ['Mixed nuts', 607, 20, 21, 54, '1 handful=30'],
  ['Dark chocolate 70%', 598, 7.8, 46, 43, '1 square=10;4 squares=40'], ['Milk chocolate', 535, 7.7, 59, 30, '1 bar=45'],
  ['Crisps, ready salted', 536, 6, 53, 34, '1 bag=25'], ['Rice cakes', 387, 8, 81, 2.8, '1 cake=8'],
  ['Hummus', 166, 7.9, 14, 9.6, '1 tbsp=30'], ['Digestive biscuit', 480, 7, 63, 21, '1 biscuit=15'],
  ['Honey', 304, 0.3, 82, 0, '1 tsp=7'], ['Jam', 250, 0.4, 62, 0.1, '1 tsp=10'],
  ['Olive oil', 884, 0, 0, 100, '1 tbsp=14;1 tsp=5', 'ml'], ['Mayonnaise', 680, 1, 1, 75, '1 tbsp=15'],
  ['Ketchup', 112, 1.3, 26, 0.2, '1 tbsp=17'],
  // Meals
  ['Margherita pizza', 266, 11, 33, 10, '1 slice=107;Whole 12-inch=650'], ['Spaghetti bolognese', 140, 7, 16, 5, '1 plate=400'],
  ['Chicken tikka masala', 150, 12, 6, 9, '1 portion=350'], ['Beef burger in bun', 254, 13, 24, 12, '1 burger=220'],
  ['Fish and chips', 230, 9, 24, 11, '1 portion=450'], ['Chicken Caesar salad', 150, 12, 5, 9, '1 bowl=300'],
  ['Sushi, mixed', 150, 6, 28, 1.5, '6 pieces=180'], ['Chicken wrap', 220, 13, 23, 8, '1 wrap=220'],
  ['Meal-deal sandwich', 240, 11, 27, 9, '1 pack=180'], ['Vegetable soup', 45, 1.5, 7, 1, '1 bowl=300', 'ml'],
  // Drinks
  ['Coffee, black', 2, 0.3, 0, 0, '1 mug=250', 'ml'], ['Flat white', 50, 3, 4, 2.6, '1 cup=230', 'ml'],
  ['Latte, semi-skimmed', 42, 2.8, 4, 1.5, '1 regular=350', 'ml'], ['Cappuccino', 38, 2.5, 3.8, 1.4, '1 regular=300', 'ml'],
  ['Tea with milk', 7, 0.4, 0.6, 0.3, '1 mug=250', 'ml'], ['Orange juice', 45, 0.7, 10, 0.2, '1 glass=200', 'ml'],
  ['Cola', 42, 0, 10.6, 0, '1 can=330', 'ml'], ['Diet cola', 0.4, 0, 0, 0, '1 can=330', 'ml'],
  ['Beer, lager', 43, 0.5, 3.6, 0, '1 pint=568;1 bottle=330', 'ml'], ['Wine, red', 85, 0.1, 2.6, 0, '1 glass=175', 'ml'],
  ['Wine, white', 82, 0.1, 2.6, 0, '1 glass=175', 'ml'], ['Protein shake, ready-to-drink', 60, 8, 4, 1.2, '1 bottle=330', 'ml']
];

const slug = (s: string) => 'b-' + s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const BUILTIN_FOODS: Food[] = ROWS.map(([name, kcal, p, c, f, serv, unit]) => ({
  id: slug(name), name, per100: { kcal, p, c, f }, source: 'builtin', unit: unit ?? 'g',
  servings: serv.split(';').map(s => { const [label, g] = s.split('='); return { label, grams: Number(g) }; })
}));
