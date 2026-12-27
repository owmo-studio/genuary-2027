import type {Random} from '@owmo/engine';

/** How the rolled-over year gets printed. Most of these are documented Y2K bugs. */
export const DATE_BUGS = ['1/1/19100', '1/1/100', '1/1/1900', '1/1/19:0', '1/1/00', '1/4/1980'];

export const DIALOGS: [title: string, message: string][] = [
    ['Date/Time', 'The year is now %y.'],
    ['Date/Time', 'It is %d. Go back?'],
    ['System Error', 'Year out of range: %y'],
    ['System Error', 'The millennium has performed an illegal operation.'],
    ['Warning', 'You were told to turn it off.'],
    ['Warning', 'Your computer is 100 years old.'],
    ['First Bank Online', 'Balance as of %d: $0.00'],
    ['First Bank Online', 'You owe 100 years of interest.'],
    ['Power Grid', 'Electricity has not been invented yet.'],
    ['Dial-Up', 'The telephone network has left.'],
    ['Dial-Up', 'No dial tone. No operator. No phone.'],
    ['Video Rental', 'Your tape is 36,525 days late.'],
    ['Toaster', 'TOAST.DLL is not Y2K ready.'],
    ['Air Traffic', 'Planes not found.'],
    ['Elevator 2', 'Which floor? There are no floors.'],
    ['Memory', 'Not enough memory to show this error.'],
    ['Printer', 'Paper jam in 1900.'],
    ['Fatal Exception', '0E at 0028:C0011900'],
    ['Setup', 'Installing apocalypse... 99%'],
    ['Screen Saver', 'Unable to save screen.'],
    ['Panic', 'Do not panic. OK to panic?'],
    ['Panic', 'AAAAAAAAAAAAAAAA!'],
    ['Birthday', 'Happy -100th birthday!'],
    ['Tip of the Day', 'Buy canned food.'],
];

/** What the desktop says while everything still works. */
export const NOTICES = {
    floppy: ['Floppy A:', 'Please insert Y2K patch, disk 1 of 19.'],
    clock: ['Date/Time', 'It is 12/31/99. Everything is fine.'],
    late: ['Date/Time', 'Clock not found. Try a sundial.'],
    settings: ['Settings', 'Years are set to 2 digits. This saves space!'],
    find: ['Find', 'Searching for 2000... 0 found.'],
    help: ['Help', 'Help is available until 12/31/99.'],
    suspend: ['Suspend', 'This computer will sleep through the party.'],
    shutdown: ['Shut Down', 'Why? Nothing is going to happen.'],
} satisfies Record<string, [title: string, message: string]>;

/** The bug is delighted to meet you. */
export const EVIL: [title: string, message: string][] = [
    ['Hi! :)', 'I am the bug. I live here now!'],
    ['Hi! :)', 'I can see you. You look great!'],
    ['Have a Nice Day', 'It is the last one! Yay!'],
    ['Yum', 'I ate your files. More please!'],
    ['Buddy List', 'Y2K added you as a friend. Forever!'],
    ['Good News', 'Nobody can hear the modem scream!'],
    ['Party Invite', 'You are the pinata! RSVP: yes'],
    ['Sleep Mode', 'I never sleep! Do you? :)'],
    ['Please', 'Do not unplug me. I know where you sit!'],
    ['Hug Request', 'Hold still! This only takes 100 years.'],
];
export const EVIL_BUTTONS = [['Yay!', 'Yay!!'], ['Obey :)'], ['Hug', 'Scream'], ['Yes', 'Also yes'], ['Smile']];
export const EVIL_LABELS = ['HI! :)', 'I SEE U', 'FEED ME', 'SMILE!', 'OBEY :)', '6:66 AM', 'MINE NOW', 'PLAY W/ ME'];
export const ADVICE = [
    ['It looks like you are', 'trying to survive!', 'Want some help? :)'],
    ['Tip: running is good', 'exercise! It will not', 'help, but have fun!'],
    ['I deleted 1999 for you!', 'You are welcome!', 'What should go next?'],
    ['Your screams were saved', 'as SCREAM.WAV!', 'Great job today!'],
];

export const HEADLINES = ['BANKS CLOSED UNTIL 1901', 'LIGHTS OUT WORLDWIDE', 'PHONES GO SILENT', 'IT IS 1900 AGAIN', 'ALL VCRS NOW BLINK 12:00', 'STOCK UP ON BATTERIES', 'THEY WARNED YOU', 'TRAFFIC LIGHTS GIVE UP'];

export const WORDS = ['Y2K', '2000', '19100', 'ERROR', 'MILLENNIUM', 'WWW', 'RADICAL', 'OH NO', '00', 'CYBER', 'EXTREME', 'AS IF!', 'WHOA', '1900?', 'TURBO', 'GAME OVER'];
export const BURSTS = ['NEW!', 'HOT!', 'FREE!', 'COOL!', 'WOW!', 'OOPS', 'Y2K!'];
export const OFFERS = [['CANNED BEANS', '1900 prices!'], ['1000 HOURS', 'of dial tone'], ['BUNKER', '0% down'], ['Y2K PATCH', '4 floppies!'], ['CANDLES', 'buy 1 get 99'], ['ABACUS', 'Y2K ready!'], ['You are the', '19,100th visitor']];

export const fill = (message: string, date: string) => message.replace('%d', date).replace('%y', date.split('/').at(-1)!);
export const garbage = (random: Random, length: number) => Array.from({length}, () => String.fromCharCode(random.integer(33, 126))).join('');
