import type { Equipment, Exercise, Muscle } from '../db/types'

export const MUSCLES: { id: Muscle; label: string }[] = [
  { id: 'chest', label: 'Chest' }, { id: 'back', label: 'Back' }, { id: 'shoulders', label: 'Shoulders' },
  { id: 'biceps', label: 'Biceps' }, { id: 'triceps', label: 'Triceps' }, { id: 'forearms', label: 'Forearms' },
  { id: 'quads', label: 'Quadriceps' }, { id: 'hamstrings', label: 'Hamstrings' }, { id: 'glutes', label: 'Glutes' },
  { id: 'calves', label: 'Calves' }, { id: 'abs', label: 'Abs & core' }, { id: 'neck_traps', label: 'Neck & traps' },
]
export const muscleLabel = (m: Muscle) => MUSCLES.find((x) => x.id === m)!.label

export const EQUIPMENT: { id: Equipment; label: string }[] = [
  { id: 'barbell', label: 'Barbell' }, { id: 'dumbbell', label: 'Dumbbells' }, { id: 'bench', label: 'Bench' },
  { id: 'machine', label: 'Machines' }, { id: 'cable', label: 'Cables' }, { id: 'pullup_bar', label: 'Pull-up / dip bar' },
  { id: 'ez_bar', label: 'EZ bar' }, { id: 'band', label: 'Bands' }, { id: 'bodyweight', label: 'Bodyweight' },
]
export const equipLabel = (e: Equipment) => EQUIPMENT.find((x) => x.id === e)!.label

const M: Record<string, Muscle> = {
  ch: 'chest', ba: 'back', sh: 'shoulders', bi: 'biceps', tr: 'triceps', fo: 'forearms', qu: 'quads',
  ha: 'hamstrings', gl: 'glutes', ca: 'calves', ab: 'abs', nt: 'neck_traps',
}
const EQ: Record<string, Equipment> = {
  bb: 'barbell', db: 'dumbbell', cb: 'cable', mc: 'machine', bw: 'bodyweight', pb: 'pullup_bar', bn: 'bench', ez: 'ez_bar', bd: 'band',
}
const LV = { b: 'beginner', i: 'intermediate', a: 'advanced' } as const

// id | name | muscle | secondary | equipment | c/i + level | sets x min-max | steps (;) | mistakes (;) | options
const RAW = `
bench|Barbell bench press|ch|tr,sh|bb,bn|cb|3x6-10|Lie with eyes under the bar, feet flat, shoulder blades pulled together;Grip just wider than shoulders and unrack over the chest;Lower to mid-chest with elbows about 45-60° from the body;Press up and slightly back until arms are straight|Bouncing the bar off the chest;Flaring elbows to 90°;Lifting hips off the bench
incline_bench|Incline barbell press|ch|sh,tr|bb,bn|ci|3x6-10|Set the bench to about 30°;Unrack over the upper chest with shoulder blades set;Lower under control to just below the collarbone;Press straight up|Bench too steep, turning it into a shoulder press;Losing shoulder blade position
db_bench|Dumbbell bench press|ch|tr,sh|db,bn|cb|3x8-12|Sit with dumbbells on thighs, then lie back;Start with dumbbells over the chest, palms forward;Lower until upper arms are level with or just below the bench;Press up without clanging the weights|Cutting depth short;Letting wrists bend back
db_incline|Incline dumbbell press|ch|sh,tr|db,bn|cb|3x8-12|Set the bench to about 30°;Press dumbbells over the upper chest;Lower slowly until you feel a stretch across the upper chest;Press up and slightly in|Bench angle above 45°;Arching so much it becomes a flat press
machine_press|Machine chest press|ch|tr,sh|mc|cb|3x8-12|Set the seat so handles line up with mid-chest;Keep shoulder blades against the pad;Press until arms are nearly straight;Return slowly without letting the stack touch|Seat too low or high;Shoulders rolling forward
pushup|Push-up|ch|tr,sh,ab|bw|cb|3x8-20|Hands just wider than shoulders, body in one straight line;Lower until the chest is a few centimetres from the floor;Push the floor away to full lockout|Hips sagging;Half reps;Head dropping first|bw=.64
incline_pushup|Incline push-up|ch|tr,sh|bw|cb|3x8-20|Hands on a bench, table or wall;Keep a straight line from head to heels;Lower the chest to the edge, then push away|Hips piking up;Hands too far forward|bw=.45
chest_dip|Chest dip|ch|tr,sh|pb|ci|3x6-12|Support yourself on parallel bars;Lean the torso forward about 30°;Lower until upper arms are roughly parallel to the floor;Press back up|Dropping too deep with shoulder pain;Staying upright|bw=1
cable_fly|Cable fly|ch|sh|cb|ib|3x10-15|Set pulleys at shoulder height and step forward;Keep a soft bend in the elbows;Bring hands together in a wide arc;Return until you feel a chest stretch|Turning it into a press;Letting the cable yank the shoulders back
pec_deck|Pec deck fly|ch|sh|mc|ib|3x10-15|Set handles level with mid-chest;Keep back against the pad;Squeeze handles together;Open slowly to a comfortable stretch|Too much weight;Shoulders lifting to the ears
db_fly|Dumbbell fly|ch|sh|db,bn|ib|3x10-15|Hold dumbbells over the chest with soft elbows;Open the arms in a wide arc;Stop at a comfortable stretch and return along the same arc|Straight elbows;Going too heavy
deadlift|Conventional deadlift|ba|ha,gl,nt,fo|bb|ca|3x4-6|Stand with the bar over mid-foot;Grip just outside the shins and lift the chest until the back is flat;Push the floor away with the bar close to the legs;Stand tall, then lower by pushing hips back|Rounding the lower back;Bar drifting forward;Jerking the bar off the floor
bb_row|Barbell row|ba|bi,sh,ha|bb|ci|3x6-10|Hinge to about 45° with a flat back;Pull the bar to the lower ribs;Pause briefly, then lower until arms are straight|Using hip drive to throw the weight;Standing up as the set gets hard
db_row|One-arm dumbbell row|ba|bi,sh|db,bn|cb|3x8-12|Support one hand and knee on a bench;Let the weight hang with a flat back;Pull the elbow towards the hip;Lower to a full stretch|Twisting the torso;Pulling to the chest with a flared elbow
seated_row|Seated cable row|ba|bi,sh|cb|cb|3x8-12|Sit tall with knees slightly bent;Pull the handle to the stomach;Squeeze the shoulder blades, then return slowly|Rocking back and forth;Shrugging
machine_row|Chest-supported machine row|ba|bi,sh|mc|cb|3x8-12|Set the pad so arms can reach full stretch;Pull elbows back past the torso;Lower under control|Chest lifting off the pad;Short range
lat_pulldown|Lat pulldown|ba|bi,fo|cb|cb|3x8-12|Grip slightly wider than shoulders, thighs locked under the pad;Lean back slightly;Pull the bar to the upper chest with elbows down;Return to full stretch|Pulling behind the neck;Swinging the torso
pullup|Pull-up|ba|bi,fo,ab|pb|ci|3x5-10|Hang with palms away, hands wider than shoulders;Pull elbows down until the chin clears the bar;Lower to straight arms|Kicking;Not reaching full hang|bw=1
chinup|Chin-up|ba|bi,fo|pb|ci|3x5-10|Hang with palms facing you at shoulder width;Pull the chest towards the bar;Lower fully|Half reps;Neck craning over the bar|bw=1
inverted_row|Inverted row|ba|bi,sh|pb|cb|3x8-15|Hang under a low bar with a straight body;Pull the chest to the bar;Lower until arms are straight|Hips sagging;Reaching with the chin|bw=.6
backpack_row|Backpack row|ba|bi,sh|bw|cb|3x10-20|Load a backpack with books or water bottles;Hinge forward with a flat back;Pull the bag to the lower ribs and lower to a full stretch|Rounding the back;Yanking with the arms
table_row|Table row|ba|bi|bw|cb|3x6-15|Lie under a sturdy table and hold the edge;Pull the chest up with a straight body;Lower until arms are straight|Using a table that can tip;Hips sagging|bw=.55
prone_w|Prone W raise|ba|sh|bw|ib|3x10-20|Lie face down with elbows bent in a W;Lift arms and chest slightly while squeezing the shoulder blades;Lower slowly|Lifting too high with the lower back;Rushing
backpack_curl|Backpack curl|bi|fo|bw|ib|3x10-20|Hold a loaded backpack by the top handle or straps;Curl with elbows by the sides;Lower slowly|Swinging;Half reps
towel_curl|Towel curl|bi|fo|bw|ib|3x8-15|Loop a towel under one foot and hold both ends;Curl while your leg resists;Lower against resistance|Leg doing no work;Leaning back
pullover|Straight-arm cable pulldown|ba|tr|cb|ib|3x10-15|Hinge slightly with arms straight on a high cable;Sweep the bar to the thighs;Return until you feel the lats stretch|Bending the elbows;Using body swing
towel_row|Band row|ba|bi|bd|cb|3x12-20|Anchor a band at chest height or around the feet;Pull elbows back past the ribs;Return slowly|Letting the band snap back;Shrugging
ohp|Overhead press|sh|tr,ab|bb|ci|3x5-8|Start with the bar on the front of the shoulders;Brace the stomach and squeeze the glutes;Press up, moving the head back then through;Lower to the collarbone|Leaning back too far;Pressing the bar forward
db_ohp|Seated dumbbell press|sh|tr|db,bn|cb|3x8-12|Sit against an upright bench;Start with dumbbells at ear height;Press overhead until arms are straight;Lower under control|Arching off the bench;Stopping halfway down
machine_ohp|Machine shoulder press|sh|tr|mc|cb|3x8-12|Set handles at shoulder height;Press without locking hard;Lower until hands are near ear level|Seat too low;Shrugging
lat_raise|Dumbbell lateral raise|sh|nt|db|ib|3x12-20|Stand with a slight forward lean;Raise arms out to shoulder height, leading with the elbows;Lower for about two seconds|Swinging;Shrugging the weight up
cable_lat_raise|Cable lateral raise|sh|nt|cb|ib|3x12-20|Stand side-on to a low pulley;Raise the arm to shoulder height;Lower slowly across the body|Leaning away to cheat;Bending the elbow more as you tire
rear_fly|Rear delt fly|sh|ba,nt|db|ib|3x12-20|Hinge forward with a flat back;Raise arms out to the side with soft elbows;Pause, then lower|Rowing instead of flying;Using momentum
face_pull|Face pull|sh|ba,nt|cb|ib|3x12-20|Set a rope at face height;Pull towards the forehead with elbows high;Turn thumbs back at the end|Too heavy;Pulling to the chest
reverse_pec|Reverse pec deck|sh|ba|mc|ib|3x12-20|Face the pad with arms at shoulder height;Open the arms back;Return slowly|Squeezing the shoulder blades first;Short range
pike_pushup|Pike push-up|sh|tr|bw|ci|3x6-12|Hips high in an inverted V;Lower the head between the hands;Press back up|Bending like a normal push-up;Elbows flaring wide|bw=.5
arnold_press|Arnold press|sh|tr|db,bn|ci|3x8-12|Start with palms facing you at chin height;Rotate palms forward as you press;Reverse on the way down|Rushing the rotation;Too heavy
bb_curl|Barbell curl|bi|fo|bb|ib|3x8-12|Stand tall with elbows by the sides;Curl without moving the upper arms;Lower to straight arms|Swinging the hips;Cutting the lowering short
ez_curl|EZ-bar curl|bi|fo|ez|ib|3x8-12|Hold the angled grips at shoulder width;Curl with elbows fixed;Lower slowly|Elbows drifting forward;Body swing
db_curl|Dumbbell curl|bi|fo|db|ib|3x8-12|Hold dumbbells by the sides;Curl while turning palms up;Lower slowly to full stretch|Swinging;Half range
incline_curl|Incline dumbbell curl|bi|fo|db,bn|ii|3x10-15|Sit on a 45-60° bench with arms hanging behind the body;Curl without moving the upper arm;Lower fully|Letting elbows come forward;Too heavy
hammer_curl|Hammer curl|bi|fo|db|ib|3x8-12|Hold dumbbells with palms facing in;Curl keeping thumbs up;Lower under control|Swinging;Elbows drifting out
cable_curl|Cable curl|bi|fo|cb|ib|3x10-15|Stand facing a low pulley;Curl with elbows fixed;Lower until the arms are straight|Leaning back;Letting the stack slam
preacher_curl|Machine preacher curl|bi|fo|mc|ib|3x10-15|Set the seat so armpits rest on the pad;Curl up smoothly;Lower to near full extension|Dropping the last part;Lifting shoulders off the pad
band_curl|Band curl|bi|fo|bd|ib|3x12-20|Stand on the band;Curl with elbows by the sides;Lower slowly|Letting the band pull you down fast;Body swing
pushdown|Triceps pushdown|tr||cb|ib|3x10-15|Stand close to a high pulley with elbows by the sides;Push down to straight arms;Return until forearms pass parallel|Elbows moving forward;Leaning on the weight
overhead_ext|Overhead dumbbell extension|tr||db|ib|3x10-15|Hold one dumbbell overhead with both hands;Lower behind the head by bending the elbows;Extend fully|Elbows flaring wide;Arching the back
cable_overhead|Overhead cable extension|tr||cb|ib|3x10-15|Face away from the pulley with the rope behind the head;Extend the arms forward and up;Return to a deep stretch|Moving the upper arms;Too heavy
skullcrusher|Skull crusher|tr||ez,bn|ii|3x8-12|Lie with the bar over the forehead;Bend the elbows to lower it just behind the head;Extend back up|Elbows flaring;Turning it into a press
close_bench|Close-grip bench press|tr|ch,sh|bb,bn|ci|3x6-10|Grip at shoulder width;Lower to the lower chest with elbows tucked;Press to lockout|Grip too narrow, straining wrists;Bouncing
bench_dip|Bench dip|tr|ch,sh|bw|cb|3x8-20|Hands on a bench edge, legs forward;Lower until elbows reach about 90°;Press up|Going too deep;Shoulders rolling forward|bw=.5
diamond_pushup|Diamond push-up|tr|ch,sh|bw|ci|3x6-15|Hands together under the chest;Lower with elbows close;Push to lockout|Hips sagging;Elbows flaring|bw=.64
wrist_curl|Wrist curl|fo||db|ib|3x12-20|Rest forearms on thighs, palms up;Let the weight roll to the fingers;Curl the wrists up|Lifting the forearms;Too heavy
reverse_curl|Reverse curl|fo|bi|bb|ib|3x10-15|Hold the bar palms down;Curl with straight wrists;Lower slowly|Wrists bending back;Swinging
farmer_carry|Farmer's carry|fo|nt,ab|db|cb|3x20-45|Pick up heavy dumbbells with a flat back;Walk tall with short steps;Put them down under control|Leaning to one side;Shrugging|timed
dead_hang|Dead hang|fo|ba|pb|ib|3x20-45|Hang from a bar with straight arms;Keep shoulders lightly engaged;Hold for time|Swinging;Letting go suddenly|timed
squat|Barbell back squat|qu|gl,ha,ab|bb|ci|3x5-8|Set the bar on the upper back and step out with feet at shoulder width;Brace, then sit down between the hips;Go at least to thighs parallel if you can stay flat-backed;Drive up through mid-foot|Knees caving in;Heels lifting;Losing the brace at the bottom
front_squat|Front squat|qu|gl,ab|bb|ca|3x5-8|Rest the bar on the front of the shoulders with elbows high;Sit straight down;Drive up keeping elbows high|Elbows dropping;Rounding the upper back
goblet_squat|Goblet squat|qu|gl,ab|db|cb|3x8-15|Hold a dumbbell against the chest;Squat between the knees with the chest up;Stand by driving through mid-foot|Heels lifting;Rounding forward
leg_press|Leg press|qu|gl,ha|mc|cb|3x8-15|Place feet at shoulder width mid-platform;Lower until knees reach about 90° or a little deeper;Press without locking the knees hard|Lower back rolling off the pad;Very short reps
hack_squat|Hack squat machine|qu|gl|mc|ci|3x8-12|Back flat on the pad, feet mid-platform;Lower to a deep, controlled bend;Drive up evenly|Heels lifting;Bouncing at the bottom
leg_ext|Leg extension|qu||mc|ib|3x10-15|Line the knees up with the machine pivot;Extend fully and pause;Lower slowly|Kicking the weight;Hips lifting off the seat
lunge|Dumbbell walking lunge|qu|gl,ha|db|cb|3x8-12|Step forward and drop the back knee towards the floor;Keep the front foot flat;Push through to the next step|Tiny steps;Front knee collapsing in
split_squat|Bulgarian split squat|qu|gl,ha|db,bn|ci|3x8-12|Rest the back foot on a bench;Lower straight down until the front thigh is parallel;Drive up through the front foot|Pushing off the back foot;Standing too close to the bench
bw_squat|Bodyweight squat|qu|gl|bw|cb|3x15-30|Feet at shoulder width, arms forward;Squat as deep as you can with heels down;Stand tall|Heels lifting;Rushing|bw=.7
rdl|Romanian deadlift|ha|gl,ba,fo|bb|ci|3x6-10|Stand with the bar at the thighs, knees soft;Push the hips back with the bar close to the legs;Stop when hamstrings are fully stretched and the back is still flat;Drive the hips forward|Rounding the back;Turning it into a squat;Bar drifting away
db_rdl|Dumbbell Romanian deadlift|ha|gl,ba|db|cb|3x8-12|Hold dumbbells in front of the thighs;Hinge back with a flat back;Return by driving hips forward|Bending the knees too much;Looking up hard
lying_curl|Lying leg curl|ha|ca|mc|ib|3x10-15|Line the knees up with the pivot;Curl the heels to the glutes;Lower slowly to straight legs|Hips lifting;Dropping the weight
seated_curl|Seated leg curl|ha|ca|mc|ib|3x10-15|Secure the thigh pad;Curl down and back;Return under control|Short range;Loose thigh pad
nordic|Nordic curl|ha|gl|bw|ia|3x3-8|Kneel with ankles held down;Lower the body slowly with straight hips;Catch yourself and push back up|Bending at the hips;Dropping fast|bw=.6
sl_hinge|Single-leg hip hinge|ha|gl|bw|cb|3x10-20|Stand on one leg with a soft knee;Hinge forward as the free leg goes back;Return by squeezing the glute|Hips twisting open;Rounding the back|bw=.6
hip_thrust|Barbell hip thrust|gl|ha,qu|bb,bn|ci|3x8-12|Upper back on a bench, bar over the hips;Drive up until the torso is level;Squeeze, then lower under control|Overarching the lower back;Feet too far forward
glute_bridge|Glute bridge|gl|ha|bw|cb|3x12-25|Lie with knees bent and feet flat;Lift the hips by squeezing the glutes;Pause, then lower|Pushing through the toes;Arching the back|bw=.5
kickback|Cable glute kickback|gl|ha|cb|ib|3x12-20|Strap a low cable to the ankle;Kick back without arching;Return slowly|Swinging;Arching the lower back
step_up|Dumbbell step-up|gl|qu|db,bn|cb|3x8-12|Place the whole foot on a bench;Stand up using the front leg;Lower slowly|Pushing off the floor leg;Box too high
abductor|Hip abduction machine|gl||mc|ib|3x12-20|Sit tall with pads outside the knees;Push out and pause;Return slowly|Bouncing;Too heavy
standing_calf|Standing calf raise|ca||mc|ib|3x10-15|Balls of the feet on the edge;Drop the heels to a full stretch;Rise as high as you can and pause|Bouncing;Skipping the stretch
seated_calf|Seated calf raise|ca||mc|ib|3x12-20|Pad above the knees;Lower the heels fully;Rise and pause|Fast half reps;Too heavy
db_calf|Dumbbell calf raise|ca||db|ib|3x12-20|Hold dumbbells and stand on a step;Lower the heels below the step;Rise and pause|Bending the knees;Bouncing
bw_calf|Single-leg calf raise|ca||bw|ib|3x12-25|Stand on one foot on a step;Lower the heel fully;Rise as high as you can|Short range;Pushing with the hands|bw=1
plank|Plank|ab|sh,gl|bw|ib|3x30-60|Elbows under shoulders, body straight;Squeeze glutes and brace;Hold while breathing|Hips sagging;Holding your breath|timed
side_plank|Side plank|ab|gl|bw|ib|3x20-45|Elbow under the shoulder, feet stacked;Lift the hips into a straight line;Hold|Hips dropping;Rolling forward|timed
crunch|Crunch|ab||bw|ib|3x12-25|Lie with knees bent;Curl the ribs towards the hips;Lower slowly|Pulling on the neck;Sitting all the way up
cable_crunch|Cable crunch|ab||cb|ib|3x10-15|Kneel facing a high rope;Curl the ribs towards the pelvis;Return to a stretch|Bending at the hips;Pulling with the arms
leg_raise|Hanging leg raise|ab|fo|pb|ii|3x8-15|Hang with straight arms;Raise the legs by curling the pelvis up;Lower without swinging|Swinging;Only bending at the hips
dead_bug|Dead bug|ab||bw|ib|3x8-15|Lie with arms up and knees at 90°;Extend the opposite arm and leg;Keep the lower back flat on the floor|Back arching;Moving too fast
mountain_climber|Mountain climber|ab|sh,qu|bw|cb|3x20-45|Start in a push-up position;Drive knees to the chest one at a time;Keep hips level|Hips bouncing;Hands too far forward|timed
bb_shrug|Barbell shrug|nt|fo|bb|ib|3x8-15|Hold the bar at the thighs;Shrug straight up;Pause and lower fully|Rolling the shoulders;Bending the elbows
db_shrug|Dumbbell shrug|nt|fo|db|ib|3x10-15|Hold dumbbells at the sides;Lift shoulders to the ears;Pause and lower|Bouncing;Leaning the head forward
upright_row|Cable upright row|nt|sh,bi|cb|ii|3x10-15|Take a shoulder-width grip on a low cable;Pull elbows up to shoulder height;Lower slowly|Narrow grip;Pulling above shoulder height
neck_flexion|Lying neck flexion|nt||bw|ib|2x15-25|Lie face up with the head off a bench edge;Lower the head slowly;Curl the chin to the chest|Jerky movement;Adding weight too soon
neck_extension|Prone neck extension|nt||bw|ib|2x15-25|Lie face down with the head off a bench edge;Lower the head gently;Raise to level|Overextending;Rushing`

export const EXERCISES: Exercise[] = RAW.trim().split('\n').map((line) => {
  const [id, name, m, sec, eq, cl, sr, steps, mist, opt] = line.split('|')
  const [sets, range] = sr.split('x')
  const [repMin, repMax] = range.split('-').map(Number)
  const o = opt ?? ''
  return {
    id, name, muscle: M[m], secondary: sec ? sec.split(',').map((x) => M[x]) : [],
    equipment: eq.split(',').map((x) => EQ[x]),
    category: cl[0] === 'c' ? 'compound' : 'isolation', level: LV[cl[1] as 'b' | 'i' | 'a'],
    sets: Number(sets), repMin, repMax, steps: steps.split(';'), mistakes: mist.split(';'),
    bwFactor: o.startsWith('bw=') ? Number(o.slice(3)) : undefined, timed: o === 'timed' || undefined,
  }
})
