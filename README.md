# Drivers' Diary (car conversion of Riders' Diary)

The 13 motorcycles are replaced by 13 GTA-style traffic cars (Karin Sultan, Karin Futo, Dinka Blista, Weeny Issi, Karin Dilettante, Bravado Buffalo, Vapid Dominator, Declasse Vigero, Imponte Phoenix, Albany Emperor, Obey Tailgater, Benefactor Schafter, Ubermacht Oracle), all built in code. Same map, jobs, police, friends and diary. Extract over your riders-diary folder and run `npx serve .` (or `npm start`).

A motorcycle road trip in the Sri Lankan hill country, for phone and desktop browsers. Every model, texture and sound is made in code. This is stage 8 of 8: thirteen motorcycles with their own physics and sound, two views with working mirrors, exhaust backfire, a lobby for up to three riders, a leaderboard, and a connected map with a town, a beach, a jungle track and a lighthouse, where petrol runs out, tyres go flat, parcels earn money, the police check your papers, and you can get off, sit on a bench, wave and take photos for your ride diary. Night falls, and you eat, drink and sleep on the way.

## Run it

It is a static site with no build step, but it needs a web server because it uses ES modules:

    npx serve .

Then open the address it prints. Run the tests with `npm test` (Node 20 or newer).

## Controls

| Action | Keyboard | Phone |
| --- | --- | --- |
| Key, start, kill switch | I, Enter, K | Key, Start, Kill |
| Throttle | W or Up | Slide up the throttle pad |
| Brakes: both, front, rear | S or Down, F, Space | Front brake, Rear brake |
| Steer | A and D, or Left and Right | Slide the steering pad |
| Gear down and up, clutch | Q and E, Shift | − and +, Clutch |
| Wheelie, stoppie | Hold J, hold N | Hold Wheelie or Stoppie |
| Headlight, indicators, horn | L, Z and X, H | Icons at the top |
| Fill up, mend a tyre, carry a parcel, show papers, renew insurance, give petrol, ask for help, eat, take a room | G when it is offered | The button that appears |
| Get off, get on, get down | T | Get off / Get on button |
| On foot: wave, sit down | Z, X | Wave, Sit |
| Sitting down: rest here | T | Rest here button |
| Photo mode | O | Camera icon, or the pause menu when upright |
| Map | M | Tap the round map |
| Wallet | C | Tap the money |
| Switch view | V | Eye icon |
| Aim a mirror | Drag it with the mouse | Drag it with a finger |
| Back to the road, pause | R, P | Pause menu |

Hold the brake when stopped to walk the bike backwards. Settings has automatic, manual and manual-with-clutch gearboxes, and three levels of riding help. Riding help straightens the bike along the road when you let go of the steering, stops the brakes locking, and above about 50 km/h makes a held key take the bend you steer into or move steadily across the road; it does nothing until you steer. Keep holding the key on a straight and the bike slows down and turns right round. With help on, only a crash into something solid at about 47 km/h or more, a very long drop or deep water brings the rider down. Automatic steering is a separate setting and is off at first. The rider revs the engine and makes the silencer bang when left standing in neutral for a few seconds; Rev when stopped turns that off. It can also keep the mirrors on screen, and reduce or turn off backfire flashes and volume. Double-tap a mirror to put it back.

## The roads

The hill road runs from the start line through the tea estates and the village up to the summit. Behind the start line it carries on into Kandewatta town, down the coast hill, along the beach and back up the jungle track to the village: a loop of about 3.2 km. A side road leads out to the lighthouse. The whole map lists the nearest petrol, tyres, food, room and viewpoint, measured along the roads.

- Petrol: the tank holds 6 to 13 litres, depending on the bike, and the last fifth is the reserve. There are three petrol stations. With an empty tank, hold the throttle to push the bike, let a friend who has stopped beside you give you a litre, or wave down a driver for 1.5 litres.
- Tyres: rough ground and hard hits in potholes can puncture one. It goes flat over about half a minute and can still be ridden slowly. Three tyre shops mend it. Settings can turn punctures off.
- Wheel rescue: get off (T), take the flat wheel out (G) and carry it. Get on the back seat of a friend's stopped bike, ride to a tyre shop, have the wheel mended, ride back and put it in. Alone, a tuk-tuk takes you each way for Rs 150. R brings you back to your bike, and T puts a flat wheel back in.
- On foot: W walks, A and D turn, S steps back. On a phone the left pad turns and the right pad walks.
- Dogs may run after a slow bike for a while. The horn sends them off. Tuk-tuks and one bus use the tarred roads.

## Photos and the ride diary

Photo mode gives you a free camera up to about 22 m from the rider: drag to look, W A S D and Q E to move (Shift is faster), wheel or pinch to zoom, F or the names at the bottom to change the look, Space or the round button to take the picture, H to hide the buttons. Blur is there on medium and high quality. Riding alone, the world stands still; with friends it goes on.

Pictures go into the ride diary with the place, the time, the distance ridden, the friends nearby and a note you can write. The diary holds 80 photos in this browser only: nothing is uploaded, and clearing the site's data removes them. Save to device keeps a copy.

## Night and rest

A day lasts 48 minutes of riding. The sun sets around half past six, the shops, stalls and street lamps light up, and the headlight reaches further in the dark. Alone, the trip goes on at the hour you left it. Settings can switch the time of day off, which keeps it at ten in the morning when you ride alone.

- Food lasts about 40 minutes of riding, water 30 and sleep 36. A badge appears when one is low. Running out never changes how the bike handles: it only stops the tips for parcels and slows your walk.
- Eat and drink at the food stalls. Each has its own dish.
- Sleep in a guest house for Rs 800, breakfast included, or sit down anywhere (X, then T) and rest for nothing, which is less refreshing.
- In the evening or at night, resting takes you to half past six in the morning; by day it takes three hours.
- With friends, everybody shares one clock, and the hours only pass when every rider is resting. The screen names who is still up.

## Money and the police

You start with Rs 2,500. Petrol is Rs 320 a litre, a puncture Rs 400 and 45 minutes of insurance Rs 1,500.

- Parcels: food stalls, guest houses and other places hand out parcels. The pay depends on the distance, with a tip for being quick; hard knocks and falls lower it. The parcel is marked on the map.
- Postcards: 24 stand on wooden stakes beside the roads. Each pays Rs 100 once, and the whole set Rs 2,000 more.
- Checkpoints: there are three. An officer waves you on or puts a hand up; stop before the line and show your papers. Riding past costs Rs 2,500, no insurance Rs 1,500 and backfiring nearby Rs 500.
- Nobody gets stuck: debt stops at a limit, and petrol for a few kilometres and tyre repairs are given on credit.

The wallet is kept in this browser. Practice rides cost nothing.

## The bikes

Choose one under Rider and bike, before a ride or in the lobby. They differ in weight, power, gearing, tyres, tank, thirst and sound.

| Bike | Kind | Good at |
| --- | --- | --- |
| Suzuki DR-Z400SM | Supermoto | Everything; the starting bike |
| Kawasaki D-Tracker, Yamaha WR250X | Supermoto | Light and quick to turn |
| Yamaha WR250F, KTM 250 EXC-F | Enduro | Mud, earth and jumps |
| Honda CRF250R | Motocross | Pull and jumps; very small tank |
| Honda XR250, XR250 Baja, XLR250 | Trail, 21-inch front wheel | Long rides; the Baja has two big headlights |
| Honda AX-1 | Road and trail | Comfort on both |
| Bajaj Pulsar NS200 | Naked | Town and hill roads |
| Suzuki Gixxer SF | Sport | Tar; sips petrol |
| Suzuki SV650 | V-twin | Speed; heavy and thirsty |

The models are drawn in code from general proportions, with plain lettering and no makers' logos. The names belong to their makers, who have nothing to do with this game.

## Leaderboard

Distance, places visited and trips are counted while you ride (not in the lesson) and kept in this browser. A place counts when you stop there; there are 18. A trip is at least 3 km with stops at two different places. A passenger collects places but no distance.

Joining the shared board is a choice: write a name, pick a country and press Join the leaderboard. That makes an anonymous sign-in, with no email or password, and shows your name, flag and totals to everybody. Leave the leaderboard deletes them. Clearing the site's data loses the sign-in, and the old row then stays under its name. 127 flags are drawn in code; other countries use the device's own flag, which Windows shows as two letters.

### Set it up in Supabase

1. Open the project in the Supabase dashboard, then SQL Editor, New query. Paste all of `supabase/leaderboard.sql` and press Run. It can be run again safely.
2. Open Authentication, Sign In / Providers, switch on Allow anonymous sign-ins, and save.
3. Reload the game, open Leaderboard and press Join the leaderboard.

Until both are done the page says the board is not switched on, and everything else works. The publishable key in `js/config.js` is the only key needed.

How it is protected: every table has row level security, players can only read their own rows, and nobody can write to a table. The functions check each report by the server's clock: no more metres than the bike's top speed allows since the last report, ten minutes at most, and no stop sooner than a straight line at 45 m/s would allow. A program could still pretend to ride at full speed day and night, and names are not checked for bad words.

## Riding with friends

Up to three can ride together. Choose Ride with friends, create a lobby and send the six-character code or the invite link. Everyone picks a rider and presses Ready, then the host starts. Friends can also join after the start, and begin next to the others. If somebody loses the connection their place is kept for 90 seconds; after a reload, Ride with friends offers to rejoin. If the host leaves, the next rider becomes host.

It uses Supabase Realtime broadcast and presence with the publishable key in `js/config.js`. The lobby needs no tables or sign-in. Channels must allow public access (Realtime settings), which is the default. Anyone who has a code can join that lobby. A bike sends about 4 to 7 messages a second while moving and under one when standing.

## Where things are

- `js/physics.js`: the motorcycle, 60 steps a second, with no graphics code, so the tests run the same file
- `js/bikes.js`: the numbers for each bike
- `js/world.js`, `course.js`, `route.js`, `sites.js`: ground, obstacles and the road
- `js/motorcycle.js`, `rider.js`, `people.js`: the models and the rider's pose
- `js/cockpit.js`, `mirrors.js`: first-person view and mirrors
- `js/terrain.js`, `town.js`, `props.js`, `flora.js`, `water.js`: the land, buildings, plants, stream and sea
- `js/needs.js`, `gifts.js`: petrol and tyres, and petrol from a friend
- `js/purse.js`, `police.js`, `cards.js`: money and parcels, checkpoints, and the postcards
- `js/photo.js`, `snap.js`, `diary.js`: photo mode, its looks and limits, and the diary
- `js/foot.js`, `gait.js`, `bench.js`: on foot, the wheel rescue, and where people can sit
- `js/clock.js`, `body.js`, `lamps.js`: the time of day, hunger and sleep, and the lights at night
- `js/map.js`: the small map and the whole one
- `js/revs.js`: the rider playing with the throttle at a standstill
- `js/backfire.js`, `flame.js`, `pop.js`: when the exhaust pops, how it looks and how it sounds
- `js/room.js`, `net.js`: lobby rules and the Realtime connection
- `js/wire.js`: what bikes send each other, and the prediction that keeps friends moving smoothly
- `js/friends.js`, `lobby.js`, `looks.js`: friends in the world, the lobby screens, and what a rider can wear
- `js/log.js`, `board.js`, `flags.js`, `supabase/leaderboard.sql`: the rider's record, the leaderboard, the flags and the database
- `js/tunnel.js`: the road tunnel
- `js/engine-worklet.js`, `audio.js`: sound
- `js/quality.js`, `post.js`: graphics levels and picture effects
- `img/`: the two loading pictures, wide and tall, both taken in the game

Address options for testing: `?q=low|medium|high`, `?bot=1` (rides by itself), `?debug`.
