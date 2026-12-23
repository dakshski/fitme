/** The same movement with different equipment or grip, commonest first. Used for one-tap switches and for second versions of a day. */
const FAMILIES = `bench db_bench machine_press smith_bench cable_press pushup
incline_bench db_incline smith_incline machine_incline incline_pushup
decline_bench db_decline machine_decline chest_dip
floor_press db_floor_press kb_floor_press
cable_fly pec_deck db_fly low_cable_fly high_cable_fly incline_fly band_fly
bb_row db_row seated_row machine_row tbar_row smith_row cs_db_row cs_tbar pendlay_row backpack_row inverted_row
lat_pulldown pullup chinup assisted_pullup neutral_pullup close_pulldown machine_pulldown band_pulldown
pullover machine_pullover db_pullover band_sa_pulldown
ohp db_ohp machine_ohp smith_ohp seated_bb_ohp arnold_press standing_db_ohp kb_press band_ohp pike_pushup
lat_raise cable_lat_raise machine_lat_raise seated_lat_raise lean_lat_raise band_lat_raise
rear_fly face_pull reverse_pec cable_rear_fly cs_rear_fly band_face_pull band_pull_apart
front_raise cable_front_raise plate_raise
bb_curl db_curl ez_curl cable_curl incline_curl machine_curl seated_db_curl alt_db_curl band_curl backpack_curl
hammer_curl rope_hammer cross_hammer band_hammer
preacher_curl ez_preacher db_preacher concentration_curl spider_curl
pushdown rope_pushdown sa_pushdown machine_tri_ext db_kickback band_pushdown bench_dip
overhead_ext cable_overhead ez_overhead sa_overhead skullcrusher db_skullcrusher band_overhead_ext
close_bench smith_close triceps_dip machine_dip diamond_pushup
wrist_curl bb_wrist_curl cable_wrist_curl behind_wrist_curl
reverse_curl ez_reverse_curl db_reverse_curl
squat front_squat hack_squat smith_squat goblet_squat pendulum_squat belt_squat bw_squat
leg_press hack_squat sl_leg_press v_squat
lunge split_squat reverse_lunge bb_lunge static_lunge smith_split_squat bw_lunge
leg_ext sl_leg_ext sissy_squat reverse_nordic
rdl db_rdl stiff_deadlift smith_rdl sl_rdl good_morning kb_deadlift
deadlift sumo_deadlift trap_bar_deadlift rack_pull
lying_curl seated_curl standing_leg_curl cable_leg_curl nordic ball_leg_curl slider_curl
hip_thrust db_hip_thrust machine_hip_thrust smith_hip_thrust bb_glute_bridge glute_bridge
kickback machine_kickback donkey_kick
abductor cable_abduction band_walk side_leg_raise
standing_calf seated_calf db_calf smith_calf leg_press_calf bb_calf bw_calf
cable_crunch machine_crunch crunch decline_situp ball_crunch
leg_raise hanging_knee_raise captain_chair lying_leg_raise reverse_crunch
plank side_plank hollow_hold ab_wheel dead_bug
db_shrug bb_shrug smith_shrug cable_shrug machine_shrug trap_bar_shrug
upright_row db_upright_row bb_upright_row`.split('\n').map((l) => l.split(' '))
export const familyIds = FAMILIES
/** Other versions of a movement, in order. An exercise can sit in two families. */
export const siblings = (id: string): string[] => [...new Set(FAMILIES.filter((f) => f.includes(id)).flat())].filter((x) => x !== id)
