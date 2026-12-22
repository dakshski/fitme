import type { Facility, Slot } from '../db/types'

export interface Ingredient { foodId: string; g: number }
export interface Recipe {
  id: string; name: string; slots: Slot[]; minutes: number
  /** Every group needs at least one of its options. */
  needs: Facility[][]
  ingredients: Ingredient[]; steps: string[]
}
export const SLOTS: { id: Slot; label: string; hint: string }[] = [
  { id: 'breakfast', label: 'Breakfast', hint: 'Within 1-2 hours of waking' },
  { id: 'midmorning', label: 'Mid-morning', hint: 'Between classes' },
  { id: 'lunch', label: 'Lunch', hint: 'Your main midday meal' },
  { id: 'preworkout', label: 'Pre-workout', hint: '60-90 min before training' },
  { id: 'postworkout', label: 'Post-workout', hint: 'Within a couple of hours after' },
  { id: 'dinner', label: 'Dinner', hint: 'Protein plus carbs' },
  { id: 'bedtime', label: 'Bedtime', hint: 'Optional, helps you reach calories' },
]
export const slotLabel = (s: Slot) => SLOTS.find((x) => x.id === s)!.label
const S: Record<string, Slot> = { b: 'breakfast', m: 'midmorning', l: 'lunch', p: 'preworkout', o: 'postworkout', d: 'dinner', n: 'bedtime' }

// id | name | slots | minutes | needs | ingredients (grams, raw unless noted) | steps
const RAW = `
oats_banana|Peanut butter banana oats|bpon|8|kettle/stove/microwave|oats:60,milk_toned:250,banana:100,pb:20|Heat the milk and pour over the oats, or simmer together for 4 minutes;Rest 3 minutes until thick;Top with sliced banana and peanut butter
overnight_oats|Overnight oats with curd|bmn|5|fridge|oats:60,curd:100,milk_toned:150,banana:100,raisins:15|Mix everything except the banana in a jar;Refrigerate overnight;Slice the banana on top and eat cold
poha_peanut|Peanut poha with curd|bm|15|stove|poha_raw:80,peanuts:25,onion:50,potato:60,oil:8,curd:150|Rinse poha in a sieve and drain for 5 minutes;Fry peanuts, onion and small potato cubes in oil until soft;Add turmeric, salt and poha, then steam for 2 minutes;Eat with curd
besan_chilla_curd|Besan chilla with curd|bmd|15|stove|besan:80,onion:40,tomato:40,oil:8,curd:150|Whisk besan with water, salt and turmeric into a pourable batter;Stir in chopped onion and tomato;Cook thin rounds in a little oil, 2 minutes a side;Serve with curd
paneer_sandwich|Paneer bhurji sandwich|bmo|12|stove|bread_brown:84,paneer:80,onion:40,tomato:40,oil:5|Fry onion and tomato for 3 minutes with salt and spices;Crumble in paneer and cook for 2 minutes;Fill into toasted bread
pb_toast|Peanut butter banana toast and milk|bmpn|5|none|bread_brown:84,pb:32,banana:100,milk_toned:250|Spread peanut butter on the bread;Add banana slices and fold;Drink the milk alongside
aloo_paratha_curd|Aloo paratha with curd|b|25|stove|atta:80,potato:120,oil:10,curd:200|Boil and mash the potato with salt, chilli and coriander;Stuff into rolled atta dough and roll out gently;Cook on a hot tawa with oil until browned;Eat with curd
suji_upma|Vegetable upma with peanuts|bm|15|stove|suji:80,peanuts:20,onion:40,carrot:40,peas:40,oil:8|Dry roast the suji for 4 minutes and set aside;Fry peanuts, onion and vegetables in oil;Add 2.5 times water, salt, then pour in suji while stirring;Cover for 3 minutes
sattu_drink|Sattu milkshake|bmpo|3|none|sattu:50,milk_toned:300,jaggery:15|Whisk sattu with a little milk to a smooth paste;Add the rest of the milk and crushed jaggery;Shake well in a bottle
sattu_savoury|Savoury sattu sharbat|mp|3|none|sattu:60,onion:15|Whisk sattu into 300 ml of cold water;Add salt, roasted cumin, lemon and chopped onion;Stir again before drinking
egg_toast|Masala omelette toast|bmod|10|stove|egg:150,bread_brown:56,onion:30,tomato:30,oil:6|Beat eggs with onion, tomato, chilli and salt;Cook in oil for 2 minutes a side;Serve on toast
boiled_eggs|Boiled eggs and banana|mpo|12|kettle/stove|egg:150,banana:130|Boil eggs for 9 minutes and cool in water;Peel, then season with salt and pepper;Eat with the banana
banana_shake|Banana peanut shake|bmpon|5|mixer|milk_toned:350,banana:130,pb:25,oats:30|Blend everything until smooth;Drink fresh
banana_peanut|Banana and roasted peanuts|mp|2|none|banana:130,peanuts:35|Dry roast the peanuts if you have a stove, or buy them roasted;Eat with the banana
curd_fruit|Curd bowl with fruit and peanuts|mpon|5|none|curd:250,banana:100,peanuts:20,jaggery:10|Add chopped fruit to the curd;Top with crushed peanuts and jaggery
chana_fruit|Roasted chana and guava|mp|2|none|chana_roasted:50,guava:120|Portion the chana into a box for the day;Eat with the guava
sprout_chaat|Moong sprouts chaat|mp|8|none|sprouts:150,onion:30,tomato:50,peanuts:20,potato_boiled:60|Mix sprouts with chopped onion, tomato and boiled potato;Season with salt, lemon and chaat masala;Top with peanuts
chana_chaat|Chickpea chaat|mlpo|10|cooker|chana:60,onion:40,tomato:50,cucumber:80,curd:100|Soak chana overnight and pressure cook for 5 whistles;Toss with the chopped vegetables, lemon and chaat masala;Serve with curd
sweet_potato_curd|Sweet potato and curd|mpo|12|stove/microwave|sweet_potato:200,curd:150|Microwave the pricked sweet potato for 7 minutes or boil until soft;Season with salt, lemon and chilli;Eat with curd
paneer_cubes|Pepper paneer cubes and fruit|mpon|5|none|paneer:80,apple:170|Cut the paneer and season with salt, pepper and lemon;Eat with the apple
dal_rice|Dal chawal with curd|ld|30|cooker|toor:60,rice_raw:100,onion:30,tomato:40,ghee:8,curd:150|Pressure cook dal with turmeric for 3-4 whistles;Cook rice separately with double the water;Fry cumin, onion and tomato in ghee and add to the dal;Serve with curd
rajma_rice|Rajma chawal|ld|35|cooker|rajma:65,rice_raw:100,onion:60,tomato:80,oil:10,curd:100|Soak rajma overnight and pressure cook for 6 whistles;Fry onion and tomato with spices until the oil separates;Add rajma and simmer for 10 minutes;Serve over rice with curd
chole_roti|Chole with roti|ld|35|cooker|chana:65,atta:90,onion:60,tomato:80,oil:10,curd:100|Soak chana overnight and pressure cook for 6 whistles;Simmer in an onion-tomato masala for 10 minutes;Make 3 rotis and serve with curd
soya_pulao|Soya chunk pulao|ldo|25|cooker/stove|soya:45,rice_raw:100,peas:50,onion:50,carrot:40,oil:10,curd:100|Soak soya in hot salted water for 10 minutes and squeeze dry;Fry onion, spices and vegetables, then soya;Add rice and double the water and cook until done;Serve with curd
soya_curry_roti|Soya curry with roti|ld|30|stove|soya:50,atta:90,onion:60,tomato:80,oil:10|Soak soya in hot water and squeeze dry;Cook an onion-tomato masala until thick;Add soya with a cup of water and simmer for 8 minutes;Serve with 3 rotis
soya_bhurji_bread|Soya bhurji with bread|bdo|15|stove|soya:45,bread_brown:84,onion:50,tomato:50,oil:8|Soak soya, squeeze dry and mince or crush it;Fry onion and tomato with spices;Add soya and cook for 5 minutes;Eat with toasted bread
paneer_roti|Paneer bhurji with roti|ld|25|stove|paneer:100,atta:90,onion:50,tomato:60,oil:8|Cook onion and tomato with spices for 5 minutes;Crumble in paneer and cook for 3 minutes;Serve with 3 rotis
palak_paneer_rice|Palak paneer with rice|ld|30|stove,mixer|paneer:100,spinach:150,rice_raw:90,onion:40,oil:10|Blanch the spinach for 2 minutes and blend;Fry onion with garlic and spices, then add spinach;Add paneer cubes and simmer for 4 minutes;Serve with rice
khichdi_curd|Moong khichdi with curd|ldn|25|cooker|moong:60,rice_raw:80,ghee:10,carrot:40,peas:40,curd:200|Rinse dal and rice together;Pressure cook with vegetables, turmeric and 4 times water for 3 whistles;Stir in ghee;Serve with curd
masoor_roti|Masoor dal with roti|ld|25|cooker/stove|masoor:65,atta:90,onion:40,tomato:50,ghee:8|Boil masoor with turmeric until soft, about 15 minutes in a pan;Temper with cumin, garlic, onion and tomato in ghee;Serve with 3 rotis
lobia_rice|Lobia masala with rice|ld|30|cooker|lobia:65,rice_raw:100,onion:50,tomato:60,oil:10|Soak lobia for 4 hours, then pressure cook for 3 whistles;Simmer in an onion-tomato masala;Serve with rice
egg_curry_rice|Egg curry with rice|ld|25|stove|egg:150,rice_raw:100,onion:60,tomato:80,oil:10|Boil and peel the eggs;Cook an onion-tomato masala until thick;Add water and eggs and simmer for 6 minutes;Serve with rice
egg_fried_rice|Egg fried rice|ldo|15|stove|egg:150,rice_raw:100,peas:50,carrot:40,oil:10|Use cold leftover rice if possible;Scramble the eggs and set aside;Fry vegetables, add rice and seasoning, then return the eggs
chicken_rice|Chicken curry with rice|ld|35|stove|chicken_raw:170,rice_raw:100,onion:60,tomato:60,oil:10|Brown onion, then add tomato, ginger-garlic and spices;Add chicken and cook covered for 18 minutes;Serve with rice
chicken_roti|Pan chicken with roti|ldo|25|stove|chicken_raw:170,atta:90,curd:80,oil:8|Coat chicken in curd, salt and spices for 10 minutes;Cook in a hot pan for 6 minutes a side until no longer pink;Serve with 3 rotis
fish_rice|Fish curry with rice|ld|30|stove|fish_raw:170,rice_raw:100,onion:50,tomato:60,oil:10|Rub fish with turmeric and salt;Cook an onion-tomato masala and add a cup of water;Simmer the fish for 8 minutes;Serve with rice
tofu_stirfry|Tofu vegetable rice bowl|ldo|20|stove|tofu:180,rice_raw:100,carrot:50,cabbage:60,oil:10|Press and cube the tofu;Fry until golden, then add vegetables;Season and serve on rice
paneer_pasta|Paneer vegetable pasta|ldo|20|stove|pasta:90,paneer:70,tomato:100,onion:40,oil:8|Boil the pasta until just tender;Cook onion and tomato into a sauce;Add paneer and pasta and toss
dalia_khichdi|Vegetable dalia with moong|bld|25|cooker/stove|dalia:70,moong:40,carrot:40,peas:40,ghee:8,curd:100|Dry roast the dalia for 3 minutes;Cook with moong, vegetables and 4 times water until soft;Finish with ghee and serve with curd
soya_noodle|Soya instant noodles|mdo|10|kettle/stove|maggi:230,soya:30|Soak the soya in boiling water for 8 minutes and squeeze dry;Cook the noodles with a little extra water;Stir in the soya
mess_curd|Mess thali plus extra curd|ld|2|mess|mess_thali:600,curd:200|Take the regular mess thali with an extra serving of dal;Add your own curd
mess_soya|Mess thali plus soya chunks|ld|10|mess,kettle/stove|mess_thali:600,soya:35|Soak soya in hot salted water for 8 minutes, squeeze dry and season;Mix into the mess dal or sabzi
mess_paneer|Mess thali plus raw paneer|ld|3|mess|mess_thali:600,paneer:80|Cut the paneer, season with salt and pepper;Eat alongside the mess thali
mess_eggs|Mess thali plus boiled eggs|ld|12|mess,kettle/stove|mess_thali:600,egg:100|Boil the eggs for 9 minutes;Eat with the mess thali
cold_paneer_sandwich|No-cook paneer sandwiches|bld|8|none|bread_brown:112,paneer:80,tomato:60,cucumber:80,curd:150|Slice or crumble the paneer and season with salt, pepper and chaat masala;Layer into 2 sandwiches with tomato and cucumber;Serve with curd
bread_chana_curd|Bread, curd and chana plate|ld|6|none|bread_brown:112,chana_roasted:50,curd:200,cucumber:100,banana:100|Mix chopped cucumber, salt and cumin into the curd;Eat with bread and a handful of roasted chana;Finish with the banana
pb_sattu_plate|Peanut butter sandwiches with sattu|ld|6|none|bread_brown:112,pb:40,sattu:40,banana:100|Make 2 sandwiches with peanut butter and sliced banana;Whisk sattu into cold water with salt, lemon and cumin and drink alongside
milk_bed|Warm milk and almonds|nm|4|none|milk_toned:300,almonds:12|Warm the milk if you can;Eat the almonds alongside
milk_dates|Milk with dates|npo|4|none|milk_toned:300,dates:40|Drink the milk with the dates, or simmer them together
curd_bowl|Curd with roasted chana|nmo|2|none|curd:250,chana_roasted:30|Season the curd with salt and cumin;Add the chana just before eating for crunch
soy_oats|Soy milk oats with peanut butter|bpon|8|kettle/stove/microwave|oats:60,soy_milk:300,banana:100,pb:25|Simmer the oats in soy milk for 4 minutes;Top with banana and peanut butter
soy_shake|Sattu soy shake|bmpon|3|none|soy_milk:300,sattu:50,jaggery:15|Whisk sattu with a little soy milk;Add the rest with jaggery and shake`

export const RECIPES: Recipe[] = RAW.trim().split('\n').map((l) => {
  const [id, name, slots, min, needs, ing, steps] = l.split('|')
  return {
    id, name, slots: [...slots].map((c) => S[c]), minutes: Number(min),
    needs: needs === 'none' ? [] : needs.split(',').map((g) => g.split('/') as Facility[]),
    ingredients: ing.split(',').map((x) => { const [foodId, g] = x.split(':'); return { foodId, g: Number(g) } }),
    steps: steps.split(';'),
  }
})

/** Ingredient alternatives: `ratio` grams of the new food replace 1 g of the old one. */
export const SWAPS: Record<string, { to: string; ratio: number; note: string }[]> = {
  paneer: [
    { to: 'soya', ratio: 0.4, note: 'Cheapest protein. Soak and squeeze first' },
    { to: 'tofu', ratio: 1.2, note: 'Less fat, dairy-free' },
    { to: 'curd', ratio: 2.5, note: 'Eat on the side instead' },
    { to: 'egg', ratio: 1.5, note: 'Scramble instead of crumbling' },
  ],
  curd: [
    { to: 'milk_toned', ratio: 1.2, note: 'Drink as a glass of milk' },
    { to: 'soy_milk', ratio: 1.2, note: 'Dairy-free' },
  ],
  milk_toned: [
    { to: 'milk_full', ratio: 1, note: 'More calories for the same glass' },
    { to: 'milk_double', ratio: 1, note: 'Less fat' },
    { to: 'soy_milk', ratio: 1, note: 'Dairy-free' },
  ],
  pb: [
    { to: 'peanuts', ratio: 1.1, note: 'Same nutrition, much cheaper' },
    { to: 'almonds', ratio: 1, note: 'Peanut-free' },
    { to: 'flax', ratio: 1, note: 'Nut-free. Use ground' },
  ],
  peanuts: [{ to: 'chana_roasted', ratio: 1.3, note: 'Less fat, nut-free' }, { to: 'cashews', ratio: 1, note: 'Peanut-free' }],
  soya: [
    { to: 'paneer', ratio: 1.8, note: 'More calories, costs more' },
    { to: 'tofu', ratio: 2.8, note: 'Softer texture' },
    { to: 'chana', ratio: 1.6, note: 'Soy-free. Soak overnight' },
  ],
  tofu: [{ to: 'paneer', ratio: 0.8, note: 'Easier to find' }, { to: 'soya', ratio: 0.35, note: 'Cheapest option' }],
  chicken_raw: [{ to: 'soya', ratio: 0.42, note: 'Vegetarian, similar protein' }, { to: 'egg', ratio: 1.3, note: 'Quick to cook' }, { to: 'paneer', ratio: 0.8, note: 'Vegetarian' }],
  fish_raw: [{ to: 'chicken_raw', ratio: 1, note: 'Similar protein' }, { to: 'egg', ratio: 1.2, note: 'Quick to cook' }],
  egg: [{ to: 'paneer', ratio: 0.6, note: 'Egg-free' }, { to: 'besan', ratio: 0.55, note: 'Make a chilla instead' }],
  rajma: [{ to: 'chana', ratio: 1, note: 'Same method' }, { to: 'lobia', ratio: 1, note: 'Cooks faster' }],
  chana: [{ to: 'rajma', ratio: 1, note: 'Same method' }, { to: 'lobia', ratio: 1, note: 'Cooks faster' }],
  lobia: [{ to: 'chana', ratio: 1, note: 'Soak overnight' }, { to: 'moong', ratio: 1, note: 'No soaking' }],
  toor: [{ to: 'moong', ratio: 1, note: 'Lighter, no soaking' }, { to: 'masoor', ratio: 1, note: 'Cheapest, cooks fastest' }],
  masoor: [{ to: 'moong', ratio: 1, note: 'Similar cooking time' }, { to: 'toor', ratio: 1, note: 'Needs a cooker' }],
  moong: [{ to: 'masoor', ratio: 1, note: 'Cooks fastest' }, { to: 'toor', ratio: 1, note: 'Needs a cooker' }],
  oats: [{ to: 'dalia', ratio: 1, note: 'Cheaper. Simmer for 12 minutes' }, { to: 'muesli', ratio: 1, note: 'No cooking' }],
  bread_brown: [{ to: 'atta', ratio: 0.75, note: 'Make rotis, much cheaper' }, { to: 'bread_white', ratio: 1, note: 'Less fibre' }],
  atta: [{ to: 'rice_raw', ratio: 1, note: 'Swap roti for rice' }, { to: 'jowar', ratio: 1, note: 'Gluten-free roti' }],
  rice_raw: [{ to: 'atta', ratio: 1.05, note: 'Swap rice for roti' }],
  banana: [{ to: 'apple', ratio: 1.5, note: 'Costs more' }, { to: 'guava', ratio: 1.2, note: 'More fibre' }, { to: 'papaya', ratio: 1.6, note: 'Usually cheap' }],
  apple: [{ to: 'banana', ratio: 0.7, note: 'Cheaper, more calories' }, { to: 'guava', ratio: 0.8, note: 'More fibre' }],
  guava: [{ to: 'banana', ratio: 0.8, note: 'All year round' }, { to: 'apple', ratio: 1.2, note: 'Costs more' }],
  almonds: [{ to: 'peanuts', ratio: 1.1, note: 'A fraction of the price' }],
  ghee: [{ to: 'oil', ratio: 0.9, note: 'Dairy-free' }],
}
