import type { Allergen, Food, FoodSource, Macros, Serving } from '../db/types'
import { USDA } from './usda.generated'

/**
 * Sources, shown on every food in the app:
 *  usda   = copied by script from USDA FoodData Central (see scripts/build-usda.py)
 *  label  = typical Indian packet-label value; varies by brand, so check yours
 *  recipe = estimated from a typical home recipe
 * Prices are rough 2026 kirana estimates in rupees per 100 g and are editable in the app.
 */
type Row = [id: string, name: string, cat: string, src: number | [FoodSource, number, number, number, number, number],
  servings: string, price: number | null, packG: number, diet: Food['diet'], allergens?: string, alt?: string]

// servings: "1 glass=250,1 cup=200"
const R: Row[] = [
  // Dairy
  ['milk_full', 'Full-cream milk', 'Dairy', ['label', 66, 3.2, 4.8, 3.9, 0], '1 glass=250,½ glass=125,500 ml packet=500', 7, 500, 'veg', 'milk', 'doodh'],
  ['milk_toned', 'Toned milk', 'Dairy', ['label', 58, 3.1, 4.7, 3, 0], '1 glass=250,½ glass=125,500 ml packet=500', 5.6, 500, 'veg', 'milk', 'doodh'],
  ['milk_double', 'Double-toned / 2% milk', 'Dairy', 171267, '1 glass=250,500 ml packet=500', 5.2, 500, 'veg', 'milk', 'low fat doodh'],
  ['curd', 'Curd (whole milk)', 'Dairy', 171284, '1 katori=150,1 bowl=250,1 tbsp=15', 8, 400, 'veg', 'milk', 'dahi yogurt yoghurt'],
  ['paneer', 'Paneer', 'Dairy', ['label', 296, 18.5, 4, 23, 0], '100 g=100,50 g=50,200 g pack=200', 42, 200, 'veg', 'milk', 'cottage cheese'],
  ['milk_powder', 'Whole milk powder', 'Dairy', 170876, '1 tbsp=8,¼ cup=30', 45, 200, 'veg', 'milk'],
  ['ghee', 'Ghee', 'Fats', 171314, '1 tsp=5,1 tbsp=14', 65, 200, 'veg', 'milk', 'clarified butter'],
  ['butter', 'Butter, salted', 'Fats', 173410, '1 tsp=5,1 tbsp=14', 58, 100, 'veg', 'milk', 'makhan'],
  ['cheese_slice', 'Processed cheese slice', 'Dairy', ['label', 311, 20, 1.5, 25, 0], '1 slice=20', 70, 200, 'veg', 'milk'],
  // Protein
  ['soya', 'Soya chunks (dry)', 'Protein', ['label', 345, 52, 33, 0.5, 13], '½ cup dry=30,1 cup dry=50', 15, 200, 'vegan', 'soy', 'nutri nuggets meal maker'],
  ['tofu', 'Tofu, firm', 'Protein', 172475, '100 g=100,200 g pack=200', 35, 200, 'vegan', 'soy', 'soya paneer'],
  ['whey', 'Whey protein (optional)', 'Protein', ['label', 390, 75, 9, 6, 0], '1 scoop=33', 250, 1000, 'veg', 'milk', 'supplement'],
  ['sattu', 'Sattu (roasted chana flour)', 'Protein', ['label', 390, 21, 62, 6, 12], '2 tbsp=30,4 tbsp=60', 16, 500, 'vegan', '', 'roasted gram flour'],
  ['chana_roasted', 'Roasted chana', 'Protein', ['label', 370, 20, 60, 6, 15], '1 handful=30,1 cup=80', 20, 500, 'vegan', '', 'bhuna chana'],
  ['egg', 'Egg, whole', 'Eggs & meat', 171287, '1 egg=50,2 eggs=100,3 eggs=150', 14, 300, 'egg', 'egg', 'anda'],
  ['egg_boiled', 'Boiled egg', 'Eggs & meat', 173424, '1 egg=50,2 eggs=100,3 eggs=150', 14, 0, 'egg', 'egg', 'anda'],
  ['egg_white', 'Egg white', 'Eggs & meat', 172183, '1 white=33,4 whites=132', 14, 0, 'egg', 'egg'],
  ['chicken_raw', 'Chicken breast (raw)', 'Eggs & meat', 171077, '100 g=100,150 g=150', 36, 500, 'meat', '', 'murgh'],
  ['chicken_cooked', 'Chicken breast, roasted', 'Eggs & meat', 171477, '100 g=100,150 g=150', 48, 0, 'meat', '', 'grilled chicken'],
  ['fish_raw', 'Carp / rohu (raw)', 'Eggs & meat', 171952, '100 g=100,1 piece=120', 25, 500, 'meat', 'fish', 'machli'],
  // Grains
  ['oats', 'Oats, dry', 'Grains', 173904, '½ cup=40,1 cup=80', 18, 1000, 'vegan', 'gluten'],
  ['rice_raw', 'Rice, white (uncooked)', 'Grains', 169756, '½ cup=90,1 cup=180', 6, 1000, 'vegan', '', 'chawal'],
  ['rice', 'Rice, cooked', 'Grains', 169757, '1 katori=150,1 plate=250', 2.3, 0, 'vegan', '', 'chawal steamed'],
  ['atta', 'Atta (whole wheat flour)', 'Grains', 168893, '1 roti worth=30,1 cup=120', 4.8, 1000, 'vegan', 'gluten', 'flour'],
  ['bread_brown', 'Whole-wheat bread', 'Grains', 172688, '1 slice=28,2 slices=56,4 slices=112', 13, 400, 'vegan', 'gluten'],
  ['bread_white', 'White bread', 'Grains', 174924, '1 slice=25,2 slices=50', 11, 400, 'vegan', 'gluten'],
  ['poha_raw', 'Poha (dry flattened rice)', 'Grains', ['label', 350, 6.6, 77, 1.2, 2], '1 cup=70', 7, 500, 'vegan', '', 'chivda aval'],
  ['suji', 'Suji / rava', 'Grains', 168933, '½ cup=85', 5.5, 500, 'vegan', 'gluten', 'semolina'],
  ['dalia', 'Dalia (broken wheat, dry)', 'Grains', ['label', 345, 12, 72, 1.5, 11], '½ cup=70', 7, 500, 'vegan', 'gluten', 'bulgur'],
  ['besan', 'Besan', 'Grains', 174288, '½ cup=50,1 cup=100', 12, 500, 'vegan', '', 'gram flour chickpea'],
  ['pasta', 'Pasta, dry', 'Grains', 169736, '1 bowl=80', 18, 500, 'vegan', 'gluten', 'macaroni'],
  ['jowar', 'Jowar flour', 'Grains', 168943, '1 roti worth=40', 7, 500, 'vegan', '', 'sorghum'],
  ['cornflakes', 'Corn flakes', 'Grains', ['label', 375, 7, 85, 0.9, 3], '1 bowl=30', 40, 500, 'vegan', 'gluten'],
  ['muesli', 'Muesli', 'Grains', ['label', 395, 10, 70, 8, 8], '1 bowl=50', 50, 400, 'veg', 'gluten,tree_nut'],
  // Pulses
  ['moong', 'Moong dal (raw)', 'Pulses', 174256, '¼ cup=50', 13, 500, 'vegan', '', 'mung lentil'],
  ['masoor', 'Masoor dal (raw)', 'Pulses', 174284, '¼ cup=50', 10, 500, 'vegan', '', 'red lentil'],
  ['toor', 'Toor dal (raw)', 'Pulses', 172436, '¼ cup=50', 15, 500, 'vegan', '', 'arhar pigeon pea'],
  ['chana', 'Kabuli chana (dry)', 'Pulses', 173756, '¼ cup=50', 14, 500, 'vegan', '', 'chickpeas chole'],
  ['chana_boiled', 'Chickpeas, boiled', 'Pulses', 173757, '1 katori=150', 6, 0, 'vegan', '', 'chole kabuli chana'],
  ['rajma', 'Rajma (dry)', 'Pulses', 173744, '¼ cup=50', 16, 500, 'vegan', '', 'kidney beans'],
  ['lobia', 'Lobia (dry)', 'Pulses', 173758, '¼ cup=50', 13, 500, 'vegan', '', 'black eyed peas cowpea chawli'],
  ['sprouts', 'Moong sprouts', 'Pulses', 169957, '1 katori=100', 10, 200, 'vegan', '', 'ankurit'],
  // Nuts & seeds
  ['peanuts', 'Peanuts, raw', 'Nuts & seeds', 172430, '1 handful=30,¼ cup=36', 16, 500, 'vegan', 'peanut', 'moongphali groundnut'],
  ['pb', 'Peanut butter', 'Nuts & seeds', 172470, '1 tbsp=16,2 tbsp=32', 38, 350, 'vegan', 'peanut'],
  ['almonds', 'Almonds', 'Nuts & seeds', 170567, '5 pieces=6,10 pieces=12,1 handful=28', 85, 200, 'vegan', 'tree_nut', 'badam'],
  ['cashews', 'Cashews', 'Nuts & seeds', 170162, '10 pieces=15', 90, 200, 'vegan', 'tree_nut', 'kaju'],
  ['walnuts', 'Walnuts', 'Nuts & seeds', 170187, '4 halves=10', 110, 200, 'vegan', 'tree_nut', 'akhrot'],
  ['sesame', 'Sesame seeds', 'Nuts & seeds', 170150, '1 tbsp=9', 26, 100, 'vegan', 'sesame', 'til'],
  ['flax', 'Flax seeds', 'Nuts & seeds', 169414, '1 tbsp=10', 18, 200, 'vegan', '', 'alsi'],
  ['pumpkin_seeds', 'Pumpkin seeds', 'Nuts & seeds', 170556, '1 tbsp=10', 65, 200, 'vegan'],
  // Fruit
  ['banana', 'Banana', 'Fruit', 173944, '1 medium=100,1 large=130,2 medium=200', 6, 600, 'vegan', '', 'kela'],
  ['apple', 'Apple', 'Fruit', 171688, '1 medium=170', 16, 500, 'vegan', '', 'seb'],
  ['guava', 'Guava', 'Fruit', 173044, '1 medium=120', 8, 500, 'vegan', '', 'amrood'],
  ['papaya', 'Papaya', 'Fruit', 169926, '1 bowl=150', 5, 1000, 'vegan'],
  ['mango', 'Mango', 'Fruit', 169910, '1 medium=200', 12, 1000, 'vegan', '', 'aam'],
  ['orange', 'Orange', 'Fruit', 169097, '1 medium=130', 9, 500, 'vegan', '', 'santra'],
  ['watermelon', 'Watermelon', 'Fruit', 167765, '1 bowl=200', 3, 2000, 'vegan', '', 'tarbooz'],
  ['grapes', 'Grapes', 'Fruit', 174683, '1 bowl=150', 10, 500, 'vegan', '', 'angoor'],
  ['pomegranate', 'Pomegranate', 'Fruit', 169134, '½ fruit=90', 18, 500, 'vegan', '', 'anaar'],
  ['dates', 'Dates', 'Fruit', 168191, '2 dates=30,4 dates=60', 30, 500, 'vegan', '', 'khajoor'],
  ['raisins', 'Raisins', 'Fruit', 168164, '1 tbsp=10', 40, 200, 'vegan', '', 'kishmish'],
  // Vegetables
  ['potato', 'Potato (raw)', 'Vegetables', 170026, '1 medium=150', 3, 1000, 'vegan', '', 'aloo'],
  ['potato_boiled', 'Potato, boiled', 'Vegetables', 170440, '1 medium=140', 3.2, 0, 'vegan', '', 'aloo'],
  ['sweet_potato', 'Sweet potato (raw)', 'Vegetables', 168482, '1 medium=150', 5, 500, 'vegan', '', 'shakarkandi'],
  ['onion', 'Onion', 'Vegetables', 170000, '1 medium=100', 4, 1000, 'vegan', '', 'pyaz'],
  ['tomato', 'Tomato', 'Vegetables', 170457, '1 medium=100', 4, 500, 'vegan', '', 'tamatar'],
  ['spinach', 'Spinach', 'Vegetables', 168462, '1 bunch=200,1 cup=30', 5, 250, 'vegan', '', 'palak'],
  ['carrot', 'Carrot', 'Vegetables', 170393, '1 medium=70', 5, 500, 'vegan', '', 'gajar'],
  ['cucumber', 'Cucumber', 'Vegetables', 168409, '1 medium=200', 4, 500, 'vegan', '', 'kheera'],
  ['peas', 'Green peas', 'Vegetables', 170419, '½ cup=75', 9, 500, 'vegan', '', 'matar'],
  ['cauliflower', 'Cauliflower', 'Vegetables', 169986, '1 cup=100', 5, 500, 'vegan', '', 'gobi'],
  ['okra', 'Okra', 'Vegetables', 169260, '1 cup=100', 7, 250, 'vegan', '', 'bhindi'],
  ['cabbage', 'Cabbage', 'Vegetables', 169975, '1 cup=90', 3.5, 500, 'vegan', '', 'patta gobi'],
  // Fats, sweeteners, extras
  ['oil', 'Cooking oil', 'Fats', 171025, '1 tsp=5,1 tbsp=14', 15, 1000, 'vegan', '', 'sunflower mustard tel'],
  ['sugar', 'Sugar', 'Extras', 169655, '1 tsp=4', 4.5, 500, 'vegan', '', 'cheeni'],
  ['jaggery', 'Jaggery', 'Extras', ['label', 383, 0.4, 95, 0.1, 0], '1 piece=10', 7, 500, 'vegan', '', 'gur'],
  ['honey', 'Honey', 'Extras', 169640, '1 tsp=7,1 tbsp=21', 40, 250, 'veg', '', 'shahad'],
  ['cocoa', 'Cocoa powder', 'Extras', 169593, '1 tbsp=5', 90, 50, 'vegan'],
  ['coffee', 'Instant coffee', 'Extras', 171893, '1 tsp=2', 280, 50, 'vegan'],
  // Cooked Indian dishes (typical home recipes)
  ['roti', 'Roti', 'Indian dishes', ['recipe', 265, 9.6, 53, 2.1, 7.8], '1 roti=40,2 rotis=80,3 rotis=120', 4.5, 0, 'vegan', 'gluten', 'chapati phulka'],
  ['paratha_plain', 'Plain paratha', 'Indian dishes', ['recipe', 320, 8, 46, 11.5, 7], '1 paratha=80', 8, 0, 'veg', 'gluten,milk'],
  ['paratha_aloo', 'Aloo paratha', 'Indian dishes', ['recipe', 220, 5.2, 34, 7.2, 4.4], '1 paratha=130', 9, 0, 'veg', 'gluten,milk'],
  ['dal_cooked', 'Dal, home style', 'Indian dishes', ['recipe', 95, 5.2, 13, 2.4, 3.6], '1 katori=150,1 bowl=250', 6, 0, 'vegan', '', 'dal tadka lentil'],
  ['dal_makhani', 'Dal makhani', 'Indian dishes', ['recipe', 140, 5.5, 14, 7, 4], '1 katori=150', 16, 0, 'veg', 'milk'],
  ['rajma_curry', 'Rajma curry', 'Indian dishes', ['recipe', 115, 5.6, 15.5, 3.4, 4.6], '1 katori=150,1 bowl=250', 9, 0, 'vegan'],
  ['chole', 'Chole', 'Indian dishes', ['recipe', 140, 6, 18.5, 4.8, 5.2], '1 katori=150,1 bowl=250', 9, 0, 'vegan', '', 'chana masala'],
  ['paneer_curry', 'Paneer butter masala', 'Indian dishes', ['recipe', 210, 8, 7, 17, 1.2], '1 katori=150', 30, 0, 'veg', 'milk'],
  ['palak_paneer', 'Palak paneer', 'Indian dishes', ['recipe', 160, 8.5, 5, 12, 2], '1 katori=150', 25, 0, 'veg', 'milk'],
  ['paneer_bhurji', 'Paneer bhurji', 'Indian dishes', ['recipe', 230, 13.5, 5.5, 17.5, 1], '1 katori=120', 32, 0, 'veg', 'milk'],
  ['soya_curry', 'Soya chunk curry', 'Indian dishes', ['recipe', 115, 10.5, 9.5, 3.8, 3.2], '1 katori=150,1 bowl=250', 8, 0, 'vegan', 'soy'],
  ['aloo_sabzi', 'Aloo sabzi', 'Indian dishes', ['recipe', 115, 2, 16, 5, 2.2], '1 katori=120', 6, 0, 'vegan'],
  ['mixed_sabzi', 'Mixed vegetable sabzi', 'Indian dishes', ['recipe', 90, 2.5, 9.5, 5, 3], '1 katori=120', 8, 0, 'vegan'],
  ['kadhi', 'Kadhi', 'Indian dishes', ['recipe', 85, 3.3, 7.5, 4.6, 0.8], '1 katori=180', 6, 0, 'veg', 'milk'],
  ['sambar', 'Sambar', 'Indian dishes', ['recipe', 65, 3, 9.5, 1.7, 2.6], '1 katori=180', 6, 0, 'vegan'],
  ['idli', 'Idli', 'Indian dishes', ['recipe', 135, 4.5, 28, 0.5, 1.6], '1 idli=40,3 idlis=120', 12, 0, 'vegan'],
  ['dosa', 'Plain dosa', 'Indian dishes', ['recipe', 185, 4.4, 30, 5.2, 1.6], '1 dosa=90', 18, 0, 'vegan'],
  ['dosa_masala', 'Masala dosa', 'Indian dishes', ['recipe', 170, 3.8, 26, 5.8, 2], '1 dosa=180', 28, 0, 'vegan'],
  ['poha', 'Poha, cooked', 'Indian dishes', ['recipe', 160, 3.4, 26, 4.8, 1.6], '1 plate=200', 8, 0, 'vegan', 'peanut'],
  ['upma', 'Upma', 'Indian dishes', ['recipe', 135, 3.5, 19, 5, 1.6], '1 plate=200', 8, 0, 'vegan', 'gluten'],
  ['khichdi', 'Moong dal khichdi', 'Indian dishes', ['recipe', 120, 4.2, 20, 2.6, 1.8], '1 bowl=300', 6, 0, 'veg', 'milk'],
  ['pulao', 'Vegetable pulao', 'Indian dishes', ['recipe', 150, 3.2, 25, 4.2, 1.5], '1 plate=250', 9, 0, 'vegan'],
  ['biryani_veg', 'Veg biryani', 'Indian dishes', ['recipe', 165, 3.8, 25, 5.6, 1.8], '1 plate=300', 22, 0, 'veg', 'milk'],
  ['biryani_chicken', 'Chicken biryani', 'Indian dishes', ['recipe', 180, 9.5, 21, 6.5, 0.9], '1 plate=300', 35, 0, 'meat', 'milk'],
  ['chicken_curry', 'Chicken curry', 'Indian dishes', ['recipe', 145, 14, 4, 8.2, 0.8], '1 katori=150,1 bowl=250', 32, 0, 'meat'],
  ['egg_curry', 'Egg curry', 'Indian dishes', ['recipe', 140, 8, 5, 10, 0.9], '1 bowl (2 eggs)=220', 16, 0, 'egg', 'egg'],
  ['besan_chilla', 'Besan chilla', 'Indian dishes', ['recipe', 210, 10.5, 25, 7.8, 5], '1 chilla=70,2 chillas=140', 9, 0, 'vegan'],
  ['samosa', 'Samosa', 'Snacks', ['recipe', 310, 5, 34, 17, 2.6], '1 samosa=80', 15, 0, 'vegan', 'gluten'],
  ['pav_bhaji', 'Pav bhaji', 'Indian dishes', ['recipe', 160, 4, 23, 5.8, 2.8], '1 plate=350', 23, 0, 'veg', 'gluten,milk'],
  ['chole_bhature', 'Chole bhature', 'Indian dishes', ['recipe', 235, 6.5, 30, 10, 4], '1 plate=350', 23, 0, 'veg', 'gluten,milk'],
  ['maggi', 'Instant noodles, cooked', 'Snacks', ['label', 135, 3, 19.5, 5, 1], '1 packet=230', 7, 0, 'vegan', 'gluten', 'maggi'],
  ['chai', 'Chai with milk and sugar', 'Drinks', ['recipe', 45, 1.4, 6.6, 1.4, 0], '1 cup=150', 7, 0, 'veg', 'milk', 'tea'],
  ['chaas', 'Chaas', 'Drinks', ['recipe', 25, 1.4, 2, 1.2, 0], '1 glass=250', 4, 0, 'veg', 'milk', 'buttermilk'],
  ['lassi', 'Sweet lassi', 'Drinks', ['recipe', 85, 2.6, 12.5, 2.5, 0], '1 glass=250', 12, 0, 'veg', 'milk'],
  ['soy_milk', 'Soy milk, plain', 'Drinks', ['label', 45, 3.3, 3, 2, 0.6], '1 glass=250', 14, 1000, 'vegan', 'soy'],
  ['mess_thali', 'Mess thali (roti, rice, dal, sabzi)', 'Indian dishes', ['recipe', 130, 3.9, 22, 2.9, 2.8], '1 regular thali=550,1 large thali=700', 0, 0, 'veg', 'gluten', 'hostel tiffin'],
]

const parseServings = (s: string): Serving[] =>
  s.split(',').map((x) => { const i = x.lastIndexOf('='); return { label: x.slice(0, i), g: Number(x.slice(i + 1)) } })

export const FOODS: Food[] = R.map(([id, name, cat, src, sv, price, packG, diet, al, alt]) => {
  const usda = typeof src === 'number'
  const m: Macros = usda ? USDA[src] : { kcal: src[1], p: src[2], c: src[3], f: src[4], fi: src[5] }
  return {
    id, name, cat, alt, ...m,
    source: usda ? 'usda' : src[0], fdcId: usda ? src : undefined,
    servings: [...parseServings(sv), ...(sv.includes('100 g=') ? [] : [{ label: '100 g', g: 100 }])],
    price, packG: packG || undefined, diet, allergens: al ? (al.split(',') as Allergen[]) : [],
  }
})

export const SOURCE_LABEL: Record<FoodSource, { short: string; long: string }> = {
  usda: { short: 'USDA', long: 'Reference value from USDA FoodData Central' },
  label: { short: 'Label est.', long: 'Typical packet-label value. Brands differ, so check your pack' },
  recipe: { short: 'Recipe est.', long: 'Estimate for a typical home recipe. Oil and portion change it most' },
  custom: { short: 'Yours', long: 'Entered by you' },
}
export const FOOD_CATS = [...new Set(FOODS.map((f) => f.cat))]
