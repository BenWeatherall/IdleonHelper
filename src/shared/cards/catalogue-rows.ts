// Written by scripts/build-card-catalogue.ts from the game's code of 2026-12-20.
// Do not edit: run the script again. catalogue.ts reads it.

/** page | place | id | name | base | bonus | per level */
export const CARD_ROWS = `0|0|mushG|Green Mushroom|5|+{_Base_HP|12
0|1|mushR|Red Mushroom|10|+{_Base_LUK|3
0|2|frogG|Frog|6|+{_Base_MP|10
0|3|beanG|Bored Bean|7|+{_Base_Damage|7
0|4|slimeG|Slime|8|+{_Base_WIS|2
0|5|snakeG|Baby Boa|9|+{_Move_Spd|1
0|6|carrotO|Carrotman|10|+{_Base_AGI|2
0|7|goblinG|Glublin|10|+{%_Total_HP|2
0|8|plank|Wode Board|10|+{_Base_STR|2
0|9|frogBIG|Gigafrog|10|+{%_Card_Drop_Chance|5
0|10|poopSmall|Poop|10|+{%_Crystal_Mob_Spawn_Chance|10
0|11|ratB|Rat|10|+{%_Critical_Chance|1
0|12|branch|Walking Stick|10|+{_Base_WIS|5
0|13|acorn|Nutto|10|+{%_Money_from_Monsters|5
0|14|Crystal0|Crystal Carrot|3|+{%_Total_Drop_Rate|5
0|15|mushW|Wood Mushroom|10|+{%_Total_Accuracy|5
1|0|jarSand|Sandy Pot|10|+{%_EXP_Conversion_from_Talent|12
1|1|mimicA|Mimic|10|+{%_Total_Drop_Rate|2
1|2|crabcake|Crabcake|10|+{%_To_not_consume_Food|5
1|3|coconut|Mafioso|10|+{_Base_AGI|5
1|4|sandcastle|Sand Castle|10|+{%_Total_Accuracy|4
1|5|pincermin|Pincermin|10|+{_Weapon_Power|1
1|6|potato|Mashed Potato|10|+{%_Critical_Damage|3
1|7|steak|Tyson|10|+{_Base_STR|5
1|8|moonman|Moonmoon|10|+{%_Monster_EXP_While_Active|8
1|9|sandgiant|Sand Giant|10|+{%_Minimum_Damage|2
1|10|snailZ|Snelbie|10|+{%_Card_Drop_Chance|8
1|11|shovelR|Dig Doug|10|+{_Base_LUK|6
1|12|Crystal1|Crystal Crabal|3|+{%_EXP_from_monsters|2
1|13|Bandit_Bob|Bandit Bob|1|+{%_Money_from_Monsters|1
2|0|Copper|Copper|10|+{_Base_accuracy|4
2|1|Iron|Iron|10|+{%_Total_Mining_Efficiency|5
2|2|Gold|Gold|10|+{%_Mining_EXP|5
2|3|ForgeA|Fire Forge|10|+{%_Smithing_EXP_(Passive)|4
2|4|OakTree|Oak Tree|10|+{_Base_Defence|3
2|5|BirchTree|Birch Tree|10|+{%_Total_Choppin_Efficiency|5
2|6|JungleTree|Jungle Tree|10|+{%_Choppin_EXP|5
2|7|ForestTree|Forest Tree|10|+{%_EXP_Conversion_from_Talent|8
2|8|Fish1|Goldfish|10|+{%_Total_MP|3
2|9|Fish2|Hermit Can|10|+{%_Total_Fishing_Efficiency|5
2|10|Fish3|Jellyfish|10|+{%_Fishing_EXP|5
2|11|Bug1|Flies|10|+{%_Monster_EXP_While_Active|4
2|12|Bug2|Butterflies|10|+{%_Total_Catching_Efficiency|5
3|0|Plat|Plat|10|+{%_Mining_Away_Gains|2
3|1|Dementia|Dementia|10|+{%_Mining_Speed|4
3|2|Void|Void|10|+{%_Total_Mining_Efficiency|6
3|3|Lustre|Lustre|10|+{%_Mining_Speed|5
3|4|ForgeB|Cinder Forge|10|+{%_Smithing_EXP_(Passive)|7
3|5|PalmTree|Palm Tree|10|+{%_Choppin_Away_Gains|2
3|6|ToiletTree|Toilet Tree|10|+{%_Choppin_Speed|4
3|7|StumpTree|Stump Tree|10|+{%_Total_Accuracy|3
3|8|SaharanFoal|Saharan Foal|10|+{%_Choppin_Away_Gains|2.5
3|9|Tree7|Wispy Tree|10|+{%_Choppin_Speed|6
3|10|AlienTree|Alien Tree|10|+{%_Total_Choppin_Efficiency|8
3|11|Tree8|Cubed Tree|10|+{%_Choppin_Speed|7
3|12|Fish4|Bloach|10|+{%_Fishing_Away_Gains|2
3|13|Fish5|Skelefish|8|+{%_Total_Fishing_Efficiency|8
3|14|Fish6|Shark|10|+{%_Fishing_Speed|4
3|15|Fish7|Manta Ray|10|+{%_Fishing_EXP|10
3|16|Fish8|Kraken|10|+{%_Fishing_Away_Gains|3
3|17|Bug3|Sentient Cereal|10|+{%_Catching_EXP|5
3|18|Bug4|Fruitflies|10|+{%_Catching_Away_Gains|2
3|19|Bug5|Mosquisnow|10|+{%_Total_Catching_Efficiency|7
3|20|Bug6|Flycicle|10|+{%_Catching_Away_Gains|2.5
3|21|Bug7|Bumble Bee|10|+{%_Total_Catching_Efficiency|8
3|22|SoulCard1|Forest Soul|3|+{%_Defence_from_Equipment|3
3|23|SoulCard2|Dune Soul|3|+{_Starting_Pts_in_Worship|4
3|24|SoulCard3|Rooted Soul|3|+{_Starting_Pts_in_Worship|6
3|25|SoulCard4|Frigid Soul|4|+{%_Max_Charge|7
3|26|CritterCard1|Froge|4|+{%_Shiny_Critter_Chance|3
3|27|CritterCard2|Crabbo|4|+{%_Trapping_Efficiency|5
3|28|CritterCard3|Scorpie|4|+{%_Trapping_EXP|5
3|29|CritterCard4|Mousey|4|+{%_Shiny_Critter_Chance|5
3|30|CritterCard5|Owlio|4|+{%_EXP_from_monsters|1.25
4|0|sheep|Sheepie|11|+{%_Defence_from_Equipment|3
4|1|flake|Frost Flake|12|+{_Base_STR|7
4|2|stache|Sir Stache|13|+{%_Card_Drop_Chance|9
4|3|bloque|Bloque|14|+{_Base_AGI|7
4|4|mamoth|Mamooth|15|+{%_Total_HP|3.5
4|5|snowball|Snowman|15|+{%_Total_Damage|3
4|6|penguin|Penguin|15|+{_Base_WIS|7
4|7|thermostat|Thermister|15|+{%_Critical_Damage|4
4|8|glass|Quenchie|17|+{_Base_LUK|7
4|9|snakeB|Cryosnake|17|+{%_MP_regen_rate|5
4|10|speaker|Bop Box|17|+{%_Total_Drop_Rate|3.5
4|11|eye|Neyeptune|17|+{%_Total_Accuracy|5
4|12|ram|Dedotated Ram|20|+{_Weapon_Power|2
4|13|skele|Xylobone|15|+{%_Critical_Chance|1
4|14|skele2|Bloodbone|15|+{%_Total_Damage|3
4|15|Crystal2|Crystal Cattle|10|+{%_EXP_from_monsters|3
5|0|Starfire|Starfire|12|+{%_Mining_EXP|8
5|1|Dreadlo|Dreadlo|15|+{%_Mining_Away_Gains|3
5|2|Godshard|Godshard|400|+{%_Forge_Cap_and_SPD_(Passive)|30
5|3|Prehistrium|Prehistrium|5000|+{%_Mining_Away_Gains|5
5|4|Tree9|Maple Tree|12|+{%_Choppin_Away_Gains|3
5|5|Tree10|Dandelioli Tree|15|+{%_Choppin_Speed|8
5|6|Tree12|Bamboo|15|+{%_Total_Choppin_Efficiency|10
5|7|Tree13|Effervescent Eucalyptus|15|+{%_Choppin_Away_Gains|4
5|8|Tree14|Ancient Seaweed|1000|+{%_Choppin_Away_Gains|5
5|9|Fish9|Icefish|15|+{%_Fishing_EXP|15
5|10|Fish10|Shellfish|18|+{%_Total_Fishing_Efficiency|12
5|11|Fish11|Jumbo Shrimp|24|+{%_Fishing_Away_Gains|3.5
5|12|Fish12|Caulifish|30|+{%_Fishing_Speed|7
5|13|Bug8|Fairy|10|+{%_Catching_Speed|4
5|14|Bug9|Scarab|12|+{%_Total_Catching_Efficiency|10
5|15|Bug10|Dust Mote|15|+{%_Catching_Away_Gains|3
5|16|Bug12|Ladybug|15|+{%_Total_Catching_Efficiency|5
5|17|Bug13|Firefly|15|+{%_Catching_Speed|5
5|18|Bug14|Fractalfly|1000|+{%_Total_Catching_Efficiency|8
5|19|CritterCard6|Pingy|5|+{%_Shiny_Critter_Chance|6
5|20|CritterCard7|Bunny|6|+{%_Skill_AFK_gain_rate|1
5|21|CritterCard8|Dung Beat|7|+{%_Trapping_Efficiency|7
5|22|CritterCard9|Honker|9|+{%_Trapping_EXP|8
5|23|CritterCard10|Blobfish|12|+{%_Shiny_Critter_Chance|8
5|24|CritterCard11|Tuttle|50|+{%_Shiny_Critter_Chance|15
5|25|SoulCard5|Squishy Soul|5|+{%_Charge_Rate|5
5|26|SoulCard6|Oozie Soul|7|+{%_Max_Charge|10
5|27|SoulCard7|Breezy Soul|7|+{%_Charge_Rate|7
5|28|SoulCard8|Deepsea Soul|250|+{_Starting_Pts_in_Worship|50
5|29|SpelunkingCard0|Fearful Tunnel|100|+{%_Spelunking_EXP|4
5|30|SpelunkingCard1|Decaying Crevasse|300|+{%_Spelunking_Efficiency|8
5|31|SpelunkingCard2|Buried Church|3000|+{%_Spelunking_AFK_Gain|2
5|32|SpelunkingCard3|One Way Opening|40000|+{%_Spelunking_EXP|8
5|33|SpelunkingCard4|Plunder Cranny|150000|+{%_Spelunking_AFK_Gain|2
5|34|SpelunkingCard5|Kelp Forest|2500000|+{%_Spelunking_EXP|15
5|35|SpelunkingCard6|Burned Tunnel|4000000|+{%_Spelunking_EXP|30
6|0|mushP|Purp Mushroom|15|+{%_Money_from_Monsters|8
6|1|w4a2|TV|17|+{%_Breeding_EXP_(Passive)|5
6|2|w4a3|Donut|18|+{%_Defence_from_Equipment|4
6|3|demonP|Demon Genie|19|+{%_Crystal_Mob_Spawn_Chance|15
6|4|w4b2|Soda Can|20|+{_Star_Talent_Pts_(Passive)|5
6|5|w4b1|Flying Worm|21|+{_Base_WIS|12
6|6|w4b3|Gelatinous Cuboid|22|+{%_Lab_EXP_gain|4
6|7|w4b4|Choccie|23|+{_Weapon_Power|2.5
6|8|w4b5|Biggole Wurm|24|+{_Base_AGI|12
6|9|w4c1|Clammie|26|+{%_Multikill_per_tier|1.5
6|10|w4c2|Octodar|27|+{_Base_STR|12
6|11|w4c3|Flombeige|28|+{%_Critical_Chance_(Passive)|1.5
6|12|w4c4|Stilted Seeker|30|+{%_All_Stat|0.5
6|13|Crystal3|Crystal Custard|10|+{px_Line_Width_(Passive)|2
7|0|w5a1|Suggma|25|+{%_Multikill_per_tier|2
7|1|w5a2|Maccie|28|+{%_Defence_from_Equipment|5
7|2|w5a3|Mister Brightside|32|+{%_Total_Drop_Rate|6
7|3|w5a4|Cheese Nub|35|+{%_Skill_EXP_(Passive)|5
7|4|w5a5|Stiltmole|45|+{%_Divinity_EXP_(Passive)|6
7|5|w5b1|Molti|48|+{%_Money_from_mobs_(Passive)|7
7|6|w5b2|Purgatory Stalker|52|+{_Weapon_Power_(Passive)|1
7|7|w5b3|Citringe|60|+{%_Total_Damage|4.5
7|8|w5b4|Lampar|65|+{%_EXP_from_monsters|4
7|9|w5b5|Fire Spirit|70|+{_Base_LUK|15
7|10|w5b6|Biggole Mole|75|+{%_Mining_Speed|6
7|11|w5c1|Crawler|80|+{%_Sailing_Speed_(Passive)|4
7|12|w5c2|Tremor Wurm|100|+{%_All_Stat|1
7|13|caveB|Gloomie Mushroom|5000|+{%_Villager_EXP_(Passive)|4
7|14|caveC|Ancient Golem|10000|+{%_Total_Drop_Rate_(Passive)|4
7|15|caveD|Crystal Glunko|1000000|+{%_Total_Drop_Rate_(Passive)|6
7|16|Crystal4|Crystal Capybara|15|+{%_Skill_Efficncy_(Passive)|3
8|0|w6a1|Sprout Spirit|50|+{%_Total_Damage|5
8|1|w6a2|Ricecake|60|+{%_DEF_from_Equips_(Passive)|3
8|2|w6a3|River Spirit|75|+{%_All_Stat|1.5
8|3|w6a4|Baby Troll|85|+{%_Sneaking_EXP_(Passive)|3
8|4|w6a5|Woodlin Spirit|100|+{%_Multikill_per_tier|3
8|5|w6b1|Bamboo Spirit|150|+{%_Summoning_EXP_(Passive)|3
8|6|w6b2|Lantern Spirit|170|+{%_Farming_EXP_(Passive)|2
8|7|w6b3|Mama Troll|200|+{%_Skill_AFK_gain_rate|2
8|8|w6b4|Leek Spirit|250|+{%_Jade_Coin_gain_(Passive)|4
8|9|w6c1|Ceramic Spirit|400|+{%_Cooking_Spd_Multi_(Passive)|5
8|10|w6c2|Skydoggie Spirit|500|+{_Base_LUK|20
8|11|w6d1|Royal Egg|900|+{%_Fighting_AFK_(Passive)|1
8|12|w6d2|Minichief Spirit|1300|+{%_Total_Drop_Rate|8
8|13|w6d3|Samurai Guardian|2500|+{%_All_AFK_Gains(Passive)|1.5
8|14|Crystal5|Crystal Candalight|5000|+{%_Sneaking_Stealth_(Passive)|4
9|0|w7a1|Equinox Broadbass|5000|+{%_Spelunking_Efficiency|7
9|1|w7a2|Doodlefish|7000|+{%_Total_Damage_Multi|3
9|2|w7a3|Eamsy Earl|8500|+{%_Class_EXP_Multi|3
9|3|w7a4|Shellslug|11000|+{%_Spelunking_AFK_Gain|3
9|4|w7a5|Balloonfish|15000|+{%_Spelunk_POW_(Passive)|4
9|5|w7a6|Noble Clam|25000|+{%_Spelunking_EXP|3
9|6|w7a7|Litterfish|35000|+{%_Spelunk_Amber_(Passive)|5
9|7|w7a8|Pufferblob|65000|+{%_Class_EXP_Multi|3
9|8|w7a9|Demonblub|100000|+{%_Daily_Coral_(Passive)|2
9|9|w7a10|Spearfish|150000|+{%_Stamina_Regen_(Passive)|2
9|10|w7a11|Coralcave Crab|250000|+{%_Gallery_Bonus_(Passive)|1
9|11|w7a12|Coralcave Guardian|400000|+{%_Drop_Rate_Multi|1
9|12|w7b1|Trench Fish|100000|+{%_Research_EXP_(Passive)|1
9|13|w7b2|Boomy Mine|300000|+{%_Gaming_Bit_Multi_(Passive)|20
9|14|w7b3|Pirate Underling|500000|+{%_Flaggy_Rate_Multi_(Passive)|10
9|15|w7b4|Eggroll|900000|+{%_Research_EXP_(Passive)|2
9|16|w7b5|Jellofish|1500000|+{%_Farming_EVO_Multi_(Passive)|50
9|17|w7b6|Kelpfish|3500000|+{%_Class_EXP_Multi|5
9|18|w7b7|Mantaray|6000000|+{%_Drop_Rate_Multi|1
9|19|w7b8|Glowfish|10000000|+{%_Research_EXP_(Passive)|3
9|20|w7b9|Ancientfish|20000000|+{%_Drop_Rate_Multi|1
9|21|w7b10|Magni Pufferfin|30000000|+{%_Lumi_Hourly_Gains_(Passive)|5
9|22|w7b11|Pirate Deckhand|20000000|+{%_Research_AFK_gain_(Passive)|1
9|23|w7b12|Dreadnaught Captain|40000000|+{%_Spelunk_Amber_(Passive)|10
9|24|Crystal6|Crystal Cuttlefish|2500000|+{%_Damage_Multi_(Passive)|1.5
10|0|Ore1|Sparkie|10000|+{%_Mining_Effncy_Multi_(Passive)|25
10|1|Ore2|Flintil|20000|+{%_Mining_EXP_Multi_(Passive)|80
10|2|Ore3|Lunarite|50000|+{%_Mining_Effncy_Multi_(Passive)|50
10|3|Ore4|Celestium|100000|+{%_Multi_Ore_Drop_(Passive)|5
10|4|Ore5|Faberge|200000|+{%_Mining_EXP_Multi_(Passive)|150
10|5|Ore6|Vampirium|350000|+{%_Mining_Effncy_Multi_(Passive)|75
10|6|Ore7|Glausse|500000|+{%_Mining_Effncy_Multi_(Passive)|100
10|7|Ore8|Evermere|1000000|+{%_Mining_EXP_Multi_(Passive)|250
10|8|Ore9|Molt|2000000|+{%_Multi_Ore_Drop_(Passive)|7
10|9|Ore10|Bauble|2500000|+{%_Mining_EXP_Multi_(Passive)|300
10|10|Ore11|Gemerald|5000000|+{%_Mining_Effncy_Multi_(Passive)|150
10|11|Ore12|Topazium|10000000|+{%_Mining_EXP_Multi_(Passive)|500
10|12|Ore13|Quartz|20000000|+{%_Mining_Effncy_Multi_(Passive)|200
10|13|Ore14|Behemoure|35000000|+{%_Multi_Ore_Drop_(Passive)|18
11|0|frogP|Poisonic Frog|1.5|+{_Base_Dungeon_MP|2
11|1|frogD|Globohopper|2|+{%_Block_Chance|2
11|2|frogY|King Frog|2|+{_Base_Dungeon_Damage|1.5
11|3|frogR|Lava Slimer|2|+{%_Dungeon_Card_Chance|6
11|4|frogW|Chromatium Frog|3|+{%_Dungeon_Credits|2.5
11|5|frogGG|Eldritch Croaker|5|{%_to_start_with_RNG_orb_(Passive)|20
11|6|frogGR|Grandfrogger|1.5|{%_to_start_with_RNG_orb_(Passive)|15
11|7|frogGR2|Rotting Grandfrogger|1.5|+{%_Dungeon_Flurbos|4
11|8|frogGR3|Forlorn Grandfrogger|1.5|+{%_Dungeon_Credits|5
11|9|frogGR4|Vengeful Grandfrogger|1|+{%_Dungeon_Move_Speed|7
11|10|target|Target|2|+{_Base_Dungeon_HP|2
11|11|rocky|Grumblo|2|+{%_Dungeon_Card_Chance|8
11|12|steakR|Beefie|2|+{%_Dungeon_Money|6
11|13|totem|Lazlo|2|+{%_RNG_item_rarity|10
11|14|cactus|Cactopunk|2|+{%_Dungeon_Boss_Dmg|3
11|15|potatoB|Crescent Spud|5|+{%_Dungeon_MP_regen|5
11|16|snakeZ|Snakenhotep|1.5|+{%_Dungeon_Drop_Rate|4
11|17|snakeZ2|Enraged Snakenhotep|1.5|+{%_Total_Dungeon_Dmg|5
11|18|snakeZ3|Inevitable Snakenhotep|1.5|+{%_Dungeon_Flurbos|5
11|19|iceknight|Ice Guard|8|+{%_Dungeon_MP_regen|8
11|20|iceBossZ|Glaciaxus|2|+{%_Dungeon_Card_Chance|15
11|21|iceBossZ2|Golden Glaciaxus|1.5|+{%_Dungeon_Credits|8
11|22|iceBossZ3|Caustic Glaciaxus|1.5|+{%_Total_Dungeon_Dmg|8
12|0|slimeB|Glunko The Massive|2|+{_Weapon_Power|2
12|1|babayaga|Baba Yaga|1.5|+{%_Money_from_Monsters|10
12|2|poopBig|Dr Defecaus|1.5|+{%_Total_Damage|5
12|3|poopD|Boop|1|+{%_Fighting_AFK_gain_rate|1
12|4|wolfA|Amarok|1.5|+{%_Skill_AFK_gain_rate|2.5
12|5|wolfB|Chaotic Amarok|1.5|+{%_Fighting_AFK_gain_rate|2.5
12|6|wolfC|Radiant Amarok|10|+{_Weapon_Power|3
12|7|babaHour|Biggie Hours|1.5|+{%_Double_AFK_claim_chance|3
12|8|babaMummy|King Doot|1.5|+{%_Total_Drop_Rate|6
12|9|Boss2A|Efaunt|1.5|+{%_EXP_from_monsters|5
12|10|Boss2B|Chaotic Efaunt|1.5|+{%_Skill_EXP|3.75
12|11|Boss2C|Gilded Efaunt|11|+{_Star_Talent_Pts_(Passive)|15
12|12|mini3a|Dilapidated Slush|5|+{%_Money_from_Monsters|12
12|13|Boss3A|Chizoar|1.5|+{%_Cog_Build_Spd_(Passive)|8
12|14|Boss3B|Chaotic Chizoar|1.5|+{%_Shrine_Effects_(Passive)|5
12|15|Boss3C|Blighted Chizoar|12|+{%_All_Stat|1.5
12|16|mini4a|Mutated Mush|5|+{%_Cooking_EXP_gain|6
12|17|Boss4A|Massive Troll|2|+{%_Kitchen_Speed_(Passive)|6
12|18|Boss4B|Chaotic Troll|2|+{%_All_Skill_Efficiency|10
12|19|Boss4C|Blitzkrieg Troll|4|+{%_Total_Damage|7
12|20|mini5a|Domeo Magmus|4|+{%_Total_Drop_Rate_(Passive)|1.5
12|21|Boss5A|Kattlekruk|3|+{%_Sailing_Speed_(Passive)|6
12|22|Boss5B|Chaotic Kattlekruk|4|+{%_EXP_from_monsters|8
12|23|Boss5C|Sacrilegious Kattlekruk|5|+{%_Money_from_Monsters|18
12|24|mini6a|Demented Spiritlord|5|+{%_Fighting_AFK_gain_rate|2.5
12|25|Boss6A|Emperor|6|+{%_Total_Drop_Rate|12
12|26|Boss6B|Chaotic Emperor|9|+{%_Total_Damage_Multi|8
12|27|Boss6C|Sovereign Emperor|13|+{%_Multikill_per_tier|20
12|28|fm_rat|Verminous|100000000|+{%_Masterclass_Drops_(Passive)|1
13|0|ghost|Ghost|2|+{%_Monster_EXP_While_Active|3
13|1|xmasEvent|Giftmas Blobulyte|1.5|+{%_Total_Drop_Rate|3
13|2|xmasEvent2|Meaning of Giftmas|1.5|+{%_Money_from_Monsters|3
13|3|slimeR|Valenslime|2|+{%_Defence_from_Equipment|3
13|4|loveEvent|Loveulyte|1.5|+{%_Total_HP|5
13|5|loveEvent2|Chocco Box|1.5|+{%_Boost_Food_Effect|4
13|6|loveEvent3|Giant Rose|1.5|+{%_EXP_from_monsters|3
13|7|sheepB|Floofie|3|+{%_MP_regen_rate|3
13|8|snakeY|Shell Snake|3|+{_Base_LUK|3
13|9|EasterEvent1|Egggulyte|1.5|+{%_Card_Drop_Chance|1
13|10|EasterEvent2|Egg Capsule|1.5|+{%_Critical_Damage|1
13|11|shovelY|Plasti Doug|4|+{_Base_Defence|2
13|12|crabcakeB|Mr Blueberry|4|+{%_Total_Drop_Rate|3
13|13|SummerEvent1|Coastiolyte|8|+{%_Fishing_Away_Gains|1
13|14|SummerEvent2|Summer Spirit|8|+{%_Catching_EXP|4
13|15|xmasEvent3|Golden Giftmas Box|1|+{%_Defence_from_Equipment|3
13|16|springEvent1|Bubbulyte|1|+{%_Class_EXP_(Passive)|2
13|17|springEvent2|Spring Splendor|1|+{%_All_Skill_EXP_(Passive)|2
13|18|fallEvent1|Halloween Pumpkin|3|+{_Star_Talent_Pts_(Passive)|4
13|19|anni4Event1|IdleOn 4th Anniversary|4|+{%_Drop_Rate_(Passive)|2
13|20|cropfallEvent1|Bort The Cornhusk|6|+{%_Gold_Food_Effect_(Passive)|4
13|21|xmasEvent4|Big Ol Giftmas Box|1|+{%_Catching_Away_Gains|2
13|22|luckEvent1|Luckulyte|5|+{%_Drop_Rate_(Passive)|3
13|23|luckEvent2|Potluck|5|+{%_Money_from_Monsters|4
13|24|anni5Event1|IdleOn 5th Anniversary|6|+{%_Gold_Food_Effect_(Passive)|5
13|25|fallEvent2|Halloween Grave|5|+{%_Total_Damage_(Passive)|1
13|26|xmasEvent5|Giftmas Snowman Friend|6|+{%_Class_EXP_(Passive)|2`;

/** page | bonus | per level */
export const CARD_SET_ROWS = `0|{%_EXP_if_below_Lv_50|8
1|{%_All_Food_Effect|10
2|{%_Skill_Efficiency|8
3|{%_Skill_EXP_Gain|5
4|{%_DEF_and_ACC|5
5|{%_Skill_AFK_Gain_Rate|2
6|{%_Crit_Chance|6
7|{%_Fight_AFK_Gain_Rate|2
8|{%_Multikill_Per_Tier|6
9|{%_Class_Exp_(Multi)|10
10|{%_Skill_Exp_(Multi)|25
11|{%_more_Dungeon_Credits|5
12|{%_Dmg,_Drop,_and_EXP|6
13|{%_Drop_Rate|7`;
