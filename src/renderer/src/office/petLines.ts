/** What people say about the pets, the garden and the sign, and names for new pets. Only words here, like in lines.ts. */
import type { PetKind } from './petArt'

/** A bubble holds two lines of about 18 characters. Pets are always fine: nothing here asks for food, care or a visit. */
export const PET_LINES = {
  /** Somebody pats a pet. */
  pat: {
    cat: ['It purrs in stereo', 'Chin first. I know the rules', 'There’s the motor', 'I’ve been approved', 'My jumper is half cat now'],
    rabbit: ['Softer than my pillow', 'Those ears have good reception', 'Hello, small cloud', 'That nose never stops', 'Hop by any time'],
    tortoise: ['Nice shell. Very solid', 'No hurry. Clearly', 'It blinked! That’s a yes', 'Hello, old soul', 'You’ve got the right pace'],
    dog: ['Who’s a good dog? Correct', 'That tail could power a fan', 'Best meeting of the day', 'I got a paw! An actual paw', 'We’re best friends already'],
    duck: ['Quack to you, too', 'Not a drop sticks to it', 'You’ve heard all my bugs', 'What a fine waddle', 'I was told you’d be rubber'],
    robot: ['Its ears went beep', 'Good bot. Very good bot', 'Warm, like a laptop', 'It wagged in binary', 'Pat received. It says so']
  } satisfies Record<PetKind, string[]>,
  /** A pet sleeps at somebody's desk. */
  nap: ['Shh. We have a sleeper', 'I’ll type quietly', 'My desk has been chosen', 'It snores in lower case', 'Best colleague I’ve had', 'I’ll just reach around you', 'So that’s what my desk is for', 'Somebody’s off the clock'],
  /** The tortoise crosses the car park, and the cars wait. */
  crossing: ['Take your time, tortoise', 'Right of way: tortoise', 'It’s overtaking the bollard', 'Best traffic jam ever', 'Halfway! What a pace', 'Engines off, everybody'],
  /** A new pet arrives. */
  arrive: ['We have a new colleague!', 'Hello, you! Welcome', 'It’s already met everybody', 'It picked the best spot', 'Best hire this year', 'Does it get a badge?'],
  /** Somebody sits in the garden. */
  garden: ['Now this is an office', 'The birds are in a meeting', 'Five minutes. Or ten', 'No screen glare. Only sun', 'I can hear the grass grow', 'Fresh air. Who knew?'],
  /** Somebody sees the new sign. */
  sign: ['Ooh, new sign!', 'That’s us, up there!', 'Now the post will find us', 'You can read it from the bus', 'We look like a real studio', 'Is it straight? It’s straight']
}

/** Suggestions for a pet's name. The player can change it; 16 characters at most. */
export const PET_NAMES: Record<PetKind, string[]> = {
  cat: ['Biscuit', 'Pickle', 'Marble', 'Crumpet', 'Smudge', 'Noodle', 'Tuppence', 'Pepper', 'Semicolon', 'Mochi', 'Velvet', 'Teacup', 'Inkblot', 'Waffle', 'Mitten', 'Saffron', 'Doorstop', 'Pudding', 'Nutmeg', 'Commit'],
  rabbit: ['Thistle', 'Bramble', 'Parsnip', 'Button', 'Cotton', 'Radish', 'Dumpling', 'Fern', 'Hopscotch', 'Pebble', 'Truffle', 'Sorrel', 'Popcorn', 'Marzipan', 'Turnip', 'Bluebell', 'Snowdrop', 'Skip', 'Cabbage', 'Meringue'],
  tortoise: ['Rocket', 'Dash', 'Express', 'Boulder', 'Acorn', 'Cobble', 'Walnut', 'Sunday', 'Pronto', 'Fossil', 'Lettuce', 'Zoom', 'Mossy', 'Helmet', 'Uptime', 'Chestnut', 'Granite', 'Hurry', 'Artichoke', 'Eventually'],
  dog: ['Crumble', 'Bracken', 'Conker', 'Toast', 'Rusk', 'Maple', 'Pretzel', 'Tugboat', 'Gravy', 'Fetch', 'Wellington Boot', 'Barley', 'Dumbbell', 'Ginger', 'Muffin', 'Bumble', 'Scruff', 'Pancake', 'Teasel', 'Mustard'],
  duck: ['Splash', 'Drizzle', 'Paddle', 'Quackers', 'Custard', 'Bubbles', 'Wellie', 'Ripple', 'Reed', 'Waddle', 'Captain', 'Raindrop', 'Lemon', 'Debug', 'Breadcrumb', 'Lily', 'Snorkel', 'Float', 'Sir Quackalot', 'Willow'],
  robot: ['Widget', 'Cog', 'Rivet', 'Beep', 'Diode', 'Kilobyte', 'Transistor', 'Socket', 'Reboot', 'Toaster', 'Servo', 'Fuse', 'Magnet', 'Ping', 'Solder', 'Copper', 'Gigabark', 'Woof 2.0', 'Boop', 'Checksum']
}
