"""
Builds the ZooBot v6 training set (data/train_v6.csv) for the 20-intent taxonomy.

    python data/build_dataset_v6.py            (run from the ai-training folder; writes data/train_v7.csv)

Where the sentences come from
  1. Templates written for each intent, in English, Filipino and Taglish, filled with entity slots
     (animals, exhibits, facilities, visitor types). The animal slots deliberately mix animals Manila
     Zoo HAS (lion, zebra, capybara...) with animals it does NOT have (dog, cat, elephant, aso, pusa...),
     so the model learns the shape of the question ("Where is the ___?") instead of memorising which
     animal names belong to which intent. This is what "Where is the dog?" needs.
  2. Contrast pairs for the intents that were confused before (TICKET_PRICE vs OPERATING_HOURS,
     ANIMAL_LOCATION vs ANIMAL_HABITAT / ANIMAL_INFORMATION, FACILITY_LOCATION vs ANIMAL_LOCATION,
     NAVIGATION vs GENERAL_ZOO_INQUIRY), e.g. "Magkano ang ticket bukas?" (price) next to
     "Bukas ba ang zoo bukas?" (hours).
  3. The earlier hand-written training sentences (data/train.csv), relabelled to the new intents
     where the mapping is unambiguous; ambiguous old rows are dropped rather than guessed.
  4. Light typing noise (missing letters, swapped letters, no punctuation, lowercase, shorthand)
     on a copy of some sentences, as visitors type on phones.

The hand-written test set (data/test_v6.csv) is NOT produced here and never shares a sentence with
this file (train.py removes any overlap).
"""
import csv
import random
import re
from collections import Counter, defaultdict
from pathlib import Path

SEED = 6
random.seed(SEED)
HERE = Path(__file__).resolve().parent
PER_INTENT = 190          # target generated sentences per intent (before legacy rows and noise)

# â”€â”€â”€ Entity slots â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

ZOO_ANIMALS_EN = ["lion", "lions", "tiger", "white tiger", "bengal tiger", "zebra", "zebras", "capybara", "ostrich",
                  "cassowary", "philippine deer", "deer", "philippine eagle", "eagle", "crocodile", "saltwater crocodile",
                  "python", "burmese python", "albino python", "cobra", "samar cobra", "macaque", "monkey", "monkeys",
                  "japanese macaque", "lemur", "ring-tailed lemur", "gibbon", "hornbill", "peacock", "peafowl", "stork",
                  "painted stork", "pigeon", "nicobar pigeon", "fruit dove", "duck", "mallard duck", "heron",
                  "brahminy kite", "owl", "eagle owl", "cockatoo", "tortoise", "sulcata tortoise", "monitor lizard",
                  "sailfin lizard", "lioness", "snakes", "birds", "reptiles"]
NOT_IN_ZOO_EN = ["dog", "dogs", "cat", "cats", "elephant", "elephants", "giraffe", "panda", "hippo", "kangaroo", "bear",
                 "polar bear", "penguin", "dolphin", "gorilla", "rhino", "horse", "cow", "rabbit", "koala", "cheetah",
                 "wolf", "fox", "flamingo", "camel", "hyena", "orangutan", "chimpanzee", "tarsier", "carabao", "goat",
                 "sheep", "pig", "chicken", "shark", "whale", "unicorn", "dinosaur", "puppy", "parrot", "turtle"]
ANIMALS_FIL = ["leon", "tigre", "buwaya", "agila", "sawa", "ahas", "unggoy", "matsing", "usa", "pagong", "bayawak",
               "kuwago", "kalaw", "kalapati", "ibon", "pato", "zebra", "capybara", "ostrich",
               # not in the zoo
               "aso", "pusa", "elepante", "kabayo", "baka", "manok", "kuneho", "oso", "kambing", "baboy", "kalabaw",
               "unggoy na gorilla", "dolphin", "giraffe", "tarsier", "pating"]
ANIMALS_ANY_EN = ZOO_ANIMALS_EN + NOT_IN_ZOO_EN

EXHIBITS = ["Aviary", "aviary", "Apex Predators", "Indoor Reptiles", "Outdoor Reptiles", "Primates", "Savannah", "savana",
            "Philippine Endemic", "Zebra exhibit", "Capybara exhibit", "reptile house", "bird section", "bird exhibit",
            "big cats area", "primate section", "reptile area", "Botanical Garden"]
FACILITIES_EN = ["restroom", "comfort room", "CR", "toilet", "bathroom", "washroom", "food court", "Plaza Restaurant",
                 "Aviary Cafe", "first aid station", "clinic", "souvenir shop", "gift shop", "information desk",
                 "info desk", "ticket booth", "exit", "entrance", "main gate", "Welcome Gate", "canteen", "snack bar",
                 "water station", "drinking fountain", "breastfeeding station", "prayer room", "smoking area",
                 "bench", "picnic area", "ATM", "lost and found", "administration building", "playground"]
FACILITIES_FIL = ["CR", "banyo", "palikuran", "kubeta", "kainan", "food court", "tindahan ng souvenir", "first aid",
                  "klinika", "labasan", "pasukan", "info desk", "bilihan ng ticket", "tindahan", "inuman ng tubig",
                  "upuan", "palaruan", "Plaza Restaurant"]
VISITOR_TYPES_EN = ["students", "a student", "seniors", "senior citizens", "PWDs", "kids", "children", "a child",
                    "toddlers", "adults", "an adult", "teachers", "Manila residents", "non-Manila residents",
                    "foreigners", "tourists", "a family of four", "a group of 10", "my lola", "a 2 year old",
                    "a 5 year old", "babies"]
VISITOR_TYPES_FIL = ["estudyante", "senior", "senior citizen", "PWD", "bata", "mga bata", "matanda", "guro",
                     "taga-Maynila", "hindi taga-Maynila", "lola ko", "baby", "dalawang taong gulang", "pamilya"]
DISCOUNT_WHO_EN = ["senior citizens", "seniors", "PWDs", "students", "kids", "children", "teachers", "Manila residents",
                   "LGU employees", "persons with disability", "my grandmother", "babies", "toddlers"]
DISCOUNT_WHO_FIL = ["senior", "senior citizen", "PWD", "estudyante", "bata", "guro", "taga-Maynila", "lola", "lolo",
                    "may kapansanan", "baby"]
DAYS_EN = ["today", "tomorrow", "on Monday", "on Sunday", "on weekends", "on holidays", "on Christmas", "this Saturday",
           "on Wednesday", "tonight"]
DAYS_FIL = ["ngayon", "bukas", "sa Lunes", "sa Linggo", "tuwing weekend", "sa holiday", "sa Pasko", "ngayong Sabado",
            "sa Miyerkules", "mamaya"]
PLACES_ANY = EXHIBITS + FACILITIES_EN

pick = random.choice


def fill(template: str) -> str:
    """Replaces each {slot} in a template with a random entity of that kind."""
    slots = {
        "a": lambda: pick(ANIMALS_ANY_EN), "za": lambda: pick(ZOO_ANIMALS_EN), "na": lambda: pick(NOT_IN_ZOO_EN),
        "af": lambda: pick(ANIMALS_FIL), "ex": lambda: pick(EXHIBITS), "f": lambda: pick(FACILITIES_EN),
        "ff": lambda: pick(FACILITIES_FIL), "v": lambda: pick(VISITOR_TYPES_EN), "vf": lambda: pick(VISITOR_TYPES_FIL),
        "dw": lambda: pick(DISCOUNT_WHO_EN), "dwf": lambda: pick(DISCOUNT_WHO_FIL), "d": lambda: pick(DAYS_EN),
        "df": lambda: pick(DAYS_FIL), "p": lambda: pick(PLACES_ANY), "p2": lambda: pick(PLACES_ANY),
    }
    return re.sub(r"\{(\w+)\}", lambda m: slots[m.group(1)](), template)


# â”€â”€â”€ Templates per intent â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# {a} any animal (zoo or not), {za} zoo animal, {na} animal not in the zoo, {af} Filipino animal word,
# {ex} exhibit, {f}/{ff} facility (EN/FIL), {v}/{vf} visitor type, {dw}/{dwf} discount group,
# {d}/{df} day, {p}/{p2} any place

T = defaultdict(list)

T["ANIMAL_LOCATION"] = [
    "Where is the {a}?", "Where are the {a}?", "Where can I find the {a}?", "Where can I see the {a}?",
    "Where do you keep the {a}?", "Which exhibit is the {a} in?", "In what area is the {a}?", "Where is the {a} exhibit?",
    "Where's the {a}?", "where {a}", "{a} where?", "Where can we find {a}?", "Is there a {a} here?",
    "Do you have a {a}?", "Do you have {a} in the zoo?", "Does the zoo have a {a}?", "Is there a {na} in Manila Zoo?",
    "I want to see the {a}, where is it?", "Where should I go to see the {a}?", "Where in the zoo is the {a}?",
    "Which section has the {a}?", "Where's the {a} located?", "Can you tell me where the {a} is?",
    "Where can my kids see the {a}?", "Location of the {a}?", "Where is the {a} enclosure?", "Where are the {a} kept?",
    "Nasaan ang {af}?", "Nasaan yung {af}?", "Saan makikita ang {af}?", "Saan ko makikita ang {af}?",
    "Saan nakalagay ang {af}?", "Saan ang {af}?", "Nasan ang {af}?", "Saan po makikita ang {af}?",
    "May {af} ba dito?", "Meron bang {af} sa zoo?", "Saang exhibit ang {af}?", "Saan banda ang {af}?",
    "Gusto kong makita ang {af}, saan siya?", "Saan nakatira ang {af} dito sa zoo?",
    "Nasaan yung {a}?", "Saan makikita ang {a}?", "Saan ko makikita yung {a}?", "Where po yung {a}?",
    "Saan banda yung {a}?", "San ung {a}?", "Nasaan po ang mga {a}?", "Meron bang {a} dito?",
    "May {a} ba kayo?", "Saang area yung {a}?", "Pwede ko bang makita ang {a}? Nasaan?",
]
T["ANIMAL_INFORMATION"] = [
    "Tell me about the {a}.", "Tell me something about the {a}", "What is a {a}?", "Give me information about the {a}",
    "Facts about the {a}", "Fun facts about the {a}?", "What is the scientific name of the {a}?",
    "What's the scientific name of {a}?", "Is the {a} endangered?", "What is the conservation status of the {a}?",
    "How long does a {a} live?", "What is the lifespan of the {a}?", "How old is the {a}?",
    "What family does the {a} belong to?", "Info on the {a} please", "I want to learn about the {a}",
    "Can you describe the {a}?", "What species is the {a}?", "Is the {a} extinct?", "Is the {a} rare?",
    "Any interesting facts about {a}?", "What do you know about the {a}?", "Explain what a {a} is",
    "What kind of animal is the {a}?", "Is the {a} a mammal or a reptile?", "Is the {a} native to the Philippines?",
    "Ano ang {af}?", "Sabihin mo sa akin ang tungkol sa {af}", "Ano ang alam mo tungkol sa {af}?",
    "Ano ang siyentipikong pangalan ng {af}?", "Nanganganib na ba ang {af}?", "Ilang taon nabubuhay ang {af}?",
    "Kwento ka tungkol sa {af}", "Impormasyon tungkol sa {af}", "Anong klaseng hayop ang {af}?",
    "Tell me about {af}", "Ano ang scientific name ng {a}?", "Endangered ba ang {a}?", "Info about {a} po",
    "Ano ang fun facts tungkol sa {a}?", "Ilang taon ang lifespan ng {a}?", "Pakikuwento naman ang {a}",
    "Ano ba ang {a}?", "Anong family ng {a}?", "Pwede mo bang i-describe ang {a}?",
]
T["ANIMAL_DIET"] = [
    "What does the {a} eat?", "What do {a} eat?", "What is the diet of the {a}?", "What food does the {a} eat?",
    "What do you feed the {a}?", "When is the {a} fed?", "When is feeding time for the {a}?",
    "What time do you feed the {a}?", "Is the {a} a carnivore?", "Is the {a} a herbivore?", "Does the {a} eat meat?",
    "How much does the {a} eat?", "How often is the {a} fed?", "What's the {a}'s favorite food?", "{a} diet",
    "Feeding schedule of the {a}", "Does the {a} eat fish?", "What does a {a} eat in the wild?",
    "What are the {a} fed with?", "Is the {a} an omnivore?", "Do {a} eat fruits?",
    "Ano ang kinakain ng {af}?", "Ano ang pagkain ng {af}?", "Anong oras pinapakain ang {af}?",
    "Kumakain ba ng karne ang {af}?", "Ano ang pinapakain sa {af}?", "Kailan pinapakain ang {af}?",
    "Gaano karami kumain ang {af}?", "Ano ang diet ng {af}?", "Ano kinakain ng {a}?", "Anong food ng {a}?",
    "Ano ang diet ng {a}?", "Kailan ang feeding time ng {a}?", "Ano ang pinapakain nyo sa {a}?",
    "Carnivore ba ang {a}?", "Herbivore ba ang {a}?", "Anong oras ang pakain sa {a}?", "Kumakain ba ng isda ang {a}?",
]
T["ANIMAL_HABITAT"] = [
    "Where does the {a} live in the wild?", "What is the natural habitat of the {a}?", "What is the {a}'s habitat?",
    "Where do {a} live?", "Where does the {a} come from?", "Where are {a} native to?", "What country is the {a} from?",
    "In what environment does the {a} live?", "Does the {a} live in forests?", "Habitat of the {a}?", "{a} habitat",
    "Where is the {a} found in nature?", "What kind of place does the {a} live in?", "Do {a} live in water?",
    "Is the {a} from Africa?", "Is the {a} found in the Philippines?", "Where do wild {a} live?",
    "What climate does the {a} live in?", "Where is the {a} originally from?",
    "Saan nakatira ang {af} sa kalikasan?", "Ano ang tirahan ng {af}?", "Saan galing ang {af}?",
    "Saan naninirahan ang {af}?", "Ano ang natural na tirahan ng {af}?", "Taga-saan ang {af}?",
    "Sa gubat ba nakatira ang {af}?", "Saan nanggaling ang {af}?", "Ano ang habitat ng {af}?",
    "Ano ang habitat ng {a}?", "Saan nakatira ang {a} sa wild?", "Saan galing ang {a}?", "Tirahan ng {a}?",
    "Saan natural na nakatira ang {a}?", "Anong bansa galing ang {a}?", "Sa tubig ba nakatira ang {a}?",
]
T["ANIMAL_CHARACTERISTICS"] = [
    "How big is the {a}?", "How heavy is the {a}?", "How much does the {a} weigh?", "How tall is the {a}?",
    "How long is the {a}?", "What does the {a} look like?", "What color is the {a}?", "How fast can the {a} run?",
    "Is the {a} dangerous?", "Is the {a} venomous?", "Is the {a} poisonous?", "Is the {a} aggressive?",
    "Is the {a} friendly?", "Is the {a} nocturnal?", "Can the {a} swim?", "Can the {a} fly?", "How strong is the {a}?",
    "Does the {a} bite?", "What are the features of the {a}?", "Why does the {a} have stripes?",
    "How many legs does the {a} have?", "What is the size of the {a}?", "Weight of the {a}?", "How smart is the {a}?",
    "Does the {a} sleep during the day?", "Describe how the {a} looks", "What are the physical traits of a {a}?",
    "Gaano kalaki ang {af}?", "Gaano kabigat ang {af}?", "Ano ang itsura ng {af}?", "Anong kulay ang {af}?",
    "Delikado ba ang {af}?", "Makamandag ba ang {af}?", "Gaano kabilis ang {af}?", "Gaano kataas ang {af}?",
    "Nangangagat ba ang {af}?", "Marunong bang lumangoy ang {af}?", "Ilang kilo ang {af}?", "Mabangis ba ang {af}?",
    "Gaano kalaki ang {a}?", "Ano itsura ng {a}?", "Delikado ba ang {a}?", "Gaano kabigat ang {a}?",
    "Venomous ba ang {a}?", "Gaano kabilis tumakbo ang {a}?", "Nocturnal ba ang {a}?", "Anong kulay ng {a}?",
]
T["TICKET_PRICE"] = [
    "How much is the ticket?", "How much are the tickets?", "How much is the entrance fee?", "How much is admission?",
    "What are the ticket prices?", "What is the admission fee?", "How much does it cost to enter?",
    "How much do we need to pay?", "How much to get in?", "Ticket price?", "Entrance fee?", "How much per person?",
    "How much for {v}?", "How much is the ticket for {v}?", "What's the price for {v}?", "How much is the zoo ticket?",
    "Price of tickets {d}?", "How much is the ticket {d}?", "What are the rates?", "Admission rates please",
    "How much is the entrance for {v}?", "How much will it cost for {v}?", "Cost of entry?", "How much do adults pay?",
    "How much is the fee to enter Manila Zoo?", "Is the entrance free?", "Do I need to pay to enter?",
    "What's the entry fee for {v}?", "Ticket cost for {v}", "How much if we are {v}?", "Fees for {v}?",
    "Magkano ang ticket?", "Magkano ang tickets?", "Magkano ang entrance?", "Magkano entrance?",
    "Magkano ang bayad sa pagpasok?", "Magkano ang entrance fee?", "Magkano po ang ticket?", "Magkano tiket?",
    "Magkano ang ticket para sa {vf}?", "Magkano ang bayad ng {vf}?", "Magkano ang pasok?", "Magkano ang bayad?",
    "Magkano ang ticket {df}?", "Magkano ang tickets {df}?", "Magkano ang entrance {df}?",
    "Presyo ng ticket?", "Ano ang presyo ng ticket?", "Ano ang halaga ng tiket?", "Magkano po ang entrance fee {df}?",
    "Magkano lahat kung {vf} kami?", "Magkano po bayad para sa {vf}?", "Magkano ang pasok sa zoo?",
    "May bayad ba ang pagpasok?", "Libre ba ang pagpasok?", "Magkano po ang admission?", "Ilan ang bayad ng {vf}?",
    "Magkano kaya ang tickets?", "Ticket magkano?", "Entrance fee magkano po?", "magkano tickets ng {vf}",
    "Magkano ang ticket sa Manila Zoo?", "Magkano po ang ticket for {v}?",
]
T["TICKET_DISCOUNT"] = [
    "Is there a discount for {dw}?", "Do {dw} get a discount?", "Are there discounts?", "Any promos or discounts?",
    "Do you have a student discount?", "Is there a senior citizen discount?", "Are {dw} free?",
    "Can {dw} enter for free?", "Do {dw} need to pay?", "Who gets free entry?", "Who can enter for free?",
    "Is it free for {dw}?", "What ID do I need for the discount?", "Do I need an ID for the student discount?",
    "Is there a PWD discount?", "How much is the discount for {dw}?", "Are kids below 2 free?",
    "Do Manila residents get a discount?", "Is there a free day for seniors?", "What discounts are available?",
    "Can I use my senior ID for a discount?", "Is there a group discount?", "Free ba for {dw}?",
    "Is entry free on Wednesdays for seniors?", "What proof do residents need for the discount?",
    "May discount ba para sa {dwf}?", "May discount ba for senior citizens?", "May diskwento ba ang {dwf}?",
    "Libre ba ang {dwf}?", "Libre ba ang mga bata?", "Sino ang libre?", "May discount po ba kayo?",
    "Kailangan ba ng ID para sa discount?", "Magkano ang discount ng {dwf}?", "May student discount ba?",
    "May PWD discount ba?", "Libre ba ang senior tuwing Miyerkules?", "May promo ba kayo?",
    "Pwede bang gamitin ang senior ID para sa discount?", "Anong ID ang kailangan para sa diskwento?",
    "Discounted ba ang {dwf}?", "May bawas ba sa presyo para sa {dwf}?", "Libre po ba ang {dwf}?",
]
T["OPERATING_HOURS"] = [
    "What time does the zoo open?", "What time does the zoo close?", "What are the operating hours?",
    "What are your opening hours?", "When does the zoo open?", "When does the zoo close?", "Is the zoo open {d}?",
    "Are you open {d}?", "What time do you open {d}?", "What time do you close {d}?", "Opening hours?", "Schedule?",
    "What is the zoo schedule?", "Until what time is the zoo open?", "What time is the last entry?",
    "Is the zoo open every day?", "Is the zoo closed {d}?", "What are the hours {d}?", "When can we visit?",
    "Hours of operation?", "How late is the zoo open?", "Is the zoo open at night?", "What time should I arrive before closing?",
    "Do you open early {d}?", "Business hours?", "Is Manila Zoo open now?", "Open hours on holidays?",
    "Anong oras nagbubukas ang zoo?", "Anong oras nagsasara ang zoo?", "Anong oras bukas ang zoo?",
    "Bukas ba ang zoo {df}?", "Bukas ba kayo {df}?", "Anong oras kayo nagsasara?", "Anong oras ang huling pasok?",
    "Hanggang anong oras bukas?", "Sarado ba ang zoo {df}?", "Ano ang oras ng zoo?", "Anong oras po bukas {df}?",
    "Bukas po ba kayo araw-araw?", "Anong oras pwedeng pumasok?", "Kailan bukas ang zoo?", "Anong oras ang sara?",
    "Open ba kayo {df}?", "Anong oras open ng zoo?", "What time open {df}?", "Hanggang what time kayo open?",
    "Anong oras ang closing?", "Schedule ng zoo {df}?", "Bukas ba {df} ang Manila Zoo?", "Anong oras last entry?",
]
T["ZOO_LOCATION"] = [
    "Where is Manila Zoo?", "Where is Manila Zoo located?", "What is the address of Manila Zoo?", "Zoo address?",
    "What street is Manila Zoo on?", "Where exactly is the zoo?", "Can you give me the zoo's address?",
    "In what city is Manila Zoo?", "Where is the Manila Zoological and Botanical Garden?", "Google Maps link of the zoo?",
    "Send me the location of Manila Zoo", "What's the exact location of the zoo?", "Is Manila Zoo in Malate?",
    "How do I find Manila Zoo?", "Where is the zoo located in Manila?", "What is the zoo's location?",
    "Location of Manila Zoo please", "Pin location of the zoo", "Map of where the zoo is?",
    "Saan ang Manila Zoo?", "Saan matatagpuan ang Manila Zoo?", "Ano ang address ng Manila Zoo?",
    "Nasaan ang Manila Zoo?", "Saang kalye ang Manila Zoo?", "Saan banda ang Manila Zoo?", "Address ng zoo?",
    "Saan po located ang Manila Zoo?", "Nasa Malate ba ang Manila Zoo?", "Saan po ang zoo?",
    "Pakisend ng location ng Manila Zoo", "Saan nakapuwesto ang Manila Zoo?", "Saang lugar ang Manila Zoo?",
]
T["FACILITY_LOCATION"] = [
    "Where is the {f}?", "Where is the nearest {f}?", "Where can I find a {f}?", "Is there a {f} here?",
    "Where's the closest {f}?", "Where are the {f}s?", "I need a {f}, where is it?", "Where is the {f} near the {ex}?",
    "Is there a {f} near the {za}?", "Where can I buy food?", "Where can I eat?", "Where can I get water?",
    "Where can I buy drinks?", "Where can I pee?", "Where do I buy souvenirs?", "Where can I buy tickets?",
    "Where is the way out?", "Where is the exit?", "Nearest {f}?", "{f}?", "Do you have a {f}?",
    "Where can I charge my phone?", "Where can I rest?", "Is there a place to sit?", "Where can we have lunch?",
    "Where is the {f} located?", "Which way is the {f}?", "Location of the {f}?",
    "Nasaan ang {ff}?", "Saan ang {ff}?", "Saan ang pinakamalapit na {ff}?", "Saan may {ff}?", "May {ff} ba dito?",
    "Saan pwedeng kumain?", "Saan makakabili ng tubig?", "Saan ang CR?", "Saan ang banyo?", "Nasaan ang labasan?",
    "Saan pwedeng bumili ng pagkain?", "Saan makakabili ng souvenir?", "Saan po ang {ff}?", "Nasan ang {ff}?",
    "Saan ang {f}?", "Nasaan yung {f}?", "Saan po yung nearest {f}?", "Saan may {f} dito?", "Saan banda ang {f}?",
    "Saan ang CR malapit sa {af}?", "May CR ba malapit sa {ex}?", "Saan bibili ng ticket?",
]
T["NAVIGATION"] = [
    "How do I get to the {p}?", "How can I get to the {p}?", "How do I go to the {p}?", "Directions to the {p}",
    "Give me directions to the {p}", "Take me to the {p}", "Show me the way to the {p}", "Route to the {p}",
    "How far is the {p}?", "How far is the {p} from here?", "Which way to the {p}?", "Guide me to the {p}",
    "How do I get from the {p} to the {p2}?", "What's the fastest way to the {p}?", "Path to the {p}?",
    "How do I walk to the {p}?", "I want to go to the {p}", "Lead me to the {p}", "Best route to the {p}?",
    "How do I get to the {za}?", "How do I get to the {za} exhibit?", "Directions to the {za} please",
    "How do I reach the {p} from the {p2}?", "Is the {p} far from the {p2}?", "How many minutes walk to the {p}?",
    "How do I get there?", "Take me there", "Directions please", "How do I get back to the entrance?",
    "Wheelchair-accessible route to the {p}?", "Stroller friendly way to the {p}?",
    "Paano pumunta sa {p}?", "Paano pumunta sa {ff}?", "Paano makarating sa {p}?", "Paano ako pupunta sa {p}?",
    "Ituro mo ang daan papunta sa {p}", "Saan ang daan papunta sa {p}?", "Gaano kalayo ang {p}?",
    "Paano pumunta sa {af}?", "Paano po makakarating sa {ex}?", "Samahan mo ako papunta sa {p}",
    "Paano pumunta doon?", "Mula sa {p} papunta sa {p2}, paano?", "Malayo ba ang {p} mula dito?",
    "Pano pumunta sa {p}?", "Paano ang daan pa-{ex}?", "Ilang minuto lakad papunta sa {p}?",
    "Paano po pumunta sa {f}?", "Directions papunta sa {p}?", "Paano ako makakapunta sa {za}?",
    "Paano bumalik sa entrance?", "Saan ako dadaan papunta sa {p}?", "Pakituro ang way papunta sa {p}",
]
T["EXHIBIT_INFORMATION"] = [
    "What's in the {ex}?", "What animals are in the {ex}?", "What can I see in the {ex}?", "Tell me about the {ex}",
    "What animals live in the {ex}?", "Who lives in the {ex}?", "What is inside the {ex}?", "What exhibits are there?",
    "What exhibits does the zoo have?", "List all the exhibits", "What animals are there?", "What animals can I see?",
    "What animals do you have?", "List of all animals", "Which animals are in the {ex}?", "{ex} animals?",
    "What's the {ex} exhibit about?", "What kinds of birds are in the aviary?", "What reptiles do you have?",
    "Which animals are endangered?", "What mammals are in the zoo?", "Show me all the animals", "What is the {ex}?",
    "What can we see in the zoo?", "What are the attractions?", "What sections does the zoo have?",
    "Ano ang nasa {ex}?", "Anong mga hayop ang nasa {ex}?", "Ano ang makikita sa {ex}?", "Sino ang nakatira sa {ex}?",
    "Anong mga exhibit ang meron?", "Anong mga hayop ang meron dito?", "Ano-anong hayop ang makikita?",
    "Ilista ang lahat ng hayop", "Ano ang mga exhibit sa zoo?", "Anong meron sa {ex}?", "Ano po laman ng {ex}?",
    "Mga hayop sa {ex}?", "Anong mga ibon ang nasa aviary?", "Anong hayop ang nanganganib dito?",
    "Ano pong attractions dito?", "Ano ang makikita namin sa zoo?", "Anong klaseng hayop ang nasa {ex}?",
]
T["VISITOR_GUIDELINES"] = [
    "Can I bring my dog?", "Are pets allowed?", "Can I bring food inside?", "Is outside food allowed?",
    "Can I bring water?", "Can I smoke inside?", "Is smoking allowed?", "Can I feed the animals?",
    "Can I bring balloons?", "Can I bring a tumbler?", "What are the zoo rules?", "What is not allowed in the zoo?",
    "What are the rules for visitors?", "Is vaping allowed?", "Can I bring alcohol?", "Can I bring a speaker?",
    "Can kids go around alone?", "Can I pick flowers?", "Can I walk on the grass?", "Can I tap on the glass?",
    "Is there a dress code?", "Are drones allowed?", "Can I bring my cat?", "Can I bring my bike inside?",
    "Is flash photography allowed?", "Can I take photos of the animals?", "Are knives allowed?",
    "What items are prohibited?", "Can I bring snacks for my kids?", "Do I need to wear a mask?",
    "Pwede bang magdala ng aso?", "Pwede ba magdala ng pagkain?", "Bawal ba manigarilyo?", "Bawal ba ang pagkain sa loob?",
    "Pwede bang pakainin ang mga hayop?", "Ano ang mga bawal sa zoo?", "Ano ang mga patakaran?",
    "Pwede bang magdala ng tubig?", "Pwede ba ang lobo?", "Bawal ba ang alak?", "Pwede bang magdala ng pet?",
    "Pwede po bang mag-picture?", "Bawal ba mag-vape?", "Pwede ba magdala ng tumbler?", "Ano ang rules sa loob?",
    "Pwede bang magdala ng baon?", "Pwede bang pumitas ng bulaklak?", "Bawal ba tumapak sa damo?",
    "Allowed ba ang pets?", "Pwede ba magdala ng speaker?", "Pwede bang iwan ang bata mag-isa?",
]
T["VISITOR_SERVICES"] = [
    "Are wheelchairs available?", "Do you have wheelchairs?", "Can I rent a stroller?", "Do you have lockers?",
    "Is there free wifi?", "Do you offer guided tours?", "Can I book a tour?", "How do I make a reservation?",
    "Can I get a refund?", "How can I contact Manila Zoo?", "What is the zoo's email?", "What's the Facebook page?",
    "Is there a lost and found service?", "Can I pay with GCash?", "Do you accept credit cards?",
    "Can I buy tickets online?", "Is there an online booking?", "Do you have baggage storage?", "Is there a tram ride?",
    "Can I rent a wheelchair for my lola?", "Do you have a phone number?", "Is there a school field trip package?",
    "Can we hold a birthday party here?", "Do you have an educational program?", "Is there a mobile charging station?",
    "Are there tour guides?", "Can I cancel my reservation?", "Do you have an app?", "Is the zoo PWD friendly?",
    "May wheelchair ba kayo?", "Pwede bang humiram ng wheelchair?", "May locker ba?", "May wifi ba dito?",
    "May tour guide ba?", "Paano magpareserba?", "Pwede bang mag-refund?", "Paano makipag-ugnayan sa zoo?",
    "Ano ang email ng Manila Zoo?", "Tumatanggap ba kayo ng GCash?", "Pwede bang bumili ng ticket online?",
    "May stroller ba na pwedeng hiramin?", "Ano ang number ng Manila Zoo?", "May guided tour po ba?",
    "Pwede ba mag-book ng field trip?", "May lost and found ba?", "Pwede ba magbayad gamit card?",
]
T["GREETINGS"] = [
    "Hello", "Hi", "Hey", "Hi there", "Good morning", "Good afternoon", "Good evening", "Hello ZooBot",
    "Hi ZooBot!", "Hey there!", "Yo", "Greetings", "Hello po", "Hi po", "Kumusta", "Kamusta", "Kumusta ka?",
    "Magandang umaga", "Magandang hapon", "Magandang gabi", "Magandang araw po", "Musta", "Helloooo", "hii",
    "Thank you", "Thanks!", "Thanks a lot", "Salamat", "Salamat po", "Maraming salamat", "Bye", "Goodbye",
    "Paalam", "See you", "Ok thanks", "Thank you ZooBot", "Nice to meet you", "Who are you?", "What can you do?",
    "Ano ang kaya mong gawin?", "Sino ka?", "Hello! I have a question", "Hi, can you help me?",
    "Good morning po, may tanong ako", "Hey ZooBot, how are you?", "Ty", "Tnx", "Sige salamat", "Okay, bye!",
]
T["GENERAL_ZOO_INQUIRY"] = [
    "What is the history of Manila Zoo?", "When was Manila Zoo founded?", "How old is Manila Zoo?",
    "Who manages Manila Zoo?", "How big is the zoo?", "Who takes care of the animals?",
    "Is the zoo owned by the city?", "What is Manila Zoo known for?", "Tell me about Manila Zoo",
    "Is Manila Zoo worth visiting?", "What can I do at the zoo?", "What is the best time to visit?",
    "How long does a visit take?", "Is the zoo good for kids?", "Is the zoo crowded on weekends?",
    "What's new at the zoo?", "Why was the zoo renovated?", "What is the mission of the zoo?",
    "Does the zoo do conservation work?", "Is the zoo a public zoo?", "What is the zoo's full name?",
    "How many hectares is Manila Zoo?", "What makes Manila Zoo special?", "Is Manila Zoo the oldest zoo in Asia?",
    "Who was the first animal in the zoo?", "Can I spend a whole day here?", "Is there anything fun to do here?",
    "Ano ang kasaysayan ng Manila Zoo?", "Kailan itinayo ang Manila Zoo?", "Ilang taon na ang Manila Zoo?",
    "Sino ang namamahala sa Manila Zoo?", "Gaano kalaki ang zoo?", "Pag-aari ba ng lungsod ang zoo?",
    "Tungkol saan ang Manila Zoo?", "Sulit ba bumisita sa Manila Zoo?", "Ano ang pwedeng gawin sa zoo?",
    "Kailan ang pinakamagandang oras bumisita?", "Gaano katagal ang pagbisita?", "Maganda ba ang zoo para sa bata?",
    "Ano ang bago sa zoo?", "Sino ang nag-aalaga sa mga hayop?", "Bakit nirenovate ang zoo?",
]
T["UNKNOWN_OR_UNSUPPORTED"] = [
    "What is the weather today?", "Will it rain later?", "Who is the president of the Philippines?",
    "What is 5 plus 7?", "Tell me a joke", "What's the capital of Japan?", "How do I get to the LRT?",
    "Where is the nearest MRT station?", "What jeep goes to Quiapo?", "Recommend a hotel near Manila Zoo",
    "Where is SM Manila?", "Tell me about Avilon Zoo", "What's the best zoo in the world?", "Can you do my homework?",
    "Write me a poem", "Translate this to English", "What movies are showing?", "Who won the NBA finals?",
    "How much is bitcoin?", "What is love?", "Sing me a song", "What is your favorite color?",
    "How do I cook adobo?", "Where can I buy a phone?", "Book me a Grab", "What's the news today?",
    "asdfghjkl", "qwerty", "hmm", "???", "lol", "blah blah", "test test", "k", "123456", ":)",
    "Ano ang panahon ngayon?", "Uulan ba mamaya?", "Sino ang presidente?", "Magkano ang bitcoin?",
    "Saan ang pinakamalapit na mall?", "Anong jeep papuntang Quiapo?", "Turuan mo ako magluto",
    "Kantahan mo ako", "Gawin mo ang assignment ko", "Ano ang balita ngayon?", "Saan may simbahan malapit dito?",
    "Saan ang pinakamalapit na LRT?", "Ano ang capital ng Japan?", "Sino ang mayor ng Maynila?",
    "Paano pumunta sa Rizal Park?", "Saan may botika?", "Ikuwento mo ako ng joke",
]
T["EMERGENCY"] = [
    "Help! My child is lost", "I lost my son", "My daughter is missing", "Someone fainted", "I need a doctor",
    "There's an emergency", "Call an ambulance", "I got hurt", "I'm bleeding", "Someone is having a heart attack",
    "My kid fell and is bleeding", "An animal escaped!", "I was bitten", "I feel dizzy and sick", "There's a fire",
    "Someone stole my bag", "I lost my wallet", "Who do I call in an emergency?", "Emergency hotline?",
    "My mother collapsed", "A bee stung my son", "I can't find my friends", "I'm having an asthma attack",
    "There's a fight near the aviary", "A stranger is following us", "My child has a fever", "I sprained my ankle",
    "Tulong! Nawawala ang anak ko", "Nawala ang bata", "May nahimatay", "Kailangan ko ng doktor", "Emergency po!",
    "Nasaktan ako", "Dumudugo ang sugat ko", "May sunog", "Ninakaw ang bag ko", "Nawala ang wallet ko",
    "Nakagat ako", "Nahihilo ako", "Tumawag kayo ng ambulansya", "May nakawala na hayop!", "Inatake ng hika ang anak ko",
    "Nadapa ang anak ko", "Saklolo!", "Sino ang tatawagan sa emergency?", "Hindi ko makita ang kasama ko",
]
T["EVENTS"] = [
    "Are there any events today?", "What events are happening this weekend?", "Any shows today?",
    "What are the upcoming events?", "Is there an animal show?", "Do you have activities for kids?",
    "What's happening at the zoo this week?", "Are there events on Christmas?", "Is there a program today?",
    "Any special activities this month?", "Is there a keeper talk?", "Do you have night safari events?",
    "Event schedule?", "Are there workshops?", "Any concerts at the zoo?", "Is there a feeding show?",
    "What activities can we join?", "Any events for Halloween?", "Are there games for children?",
    "May event ba ngayon?", "Ano ang mga event ngayong linggo?", "May palabas ba?", "Ano ang mga kaganapan?",
    "May show ba mamaya?", "Ano ang mga aktibidad para sa bata?", "May programa ba sa Linggo?",
    "Ano ang mga upcoming events?", "May activity ba ngayong weekend?", "May event po ba sa Pasko?",
    "Anong mga palabas ang meron?", "May workshop ba kayo?", "Ano ang ganap sa zoo ngayon?",
]
T["PARKING"] = [
    "Is there parking?", "Where can I park?", "Do you have a parking lot?", "Is parking free?", "How much is parking?",
    "Where do buses park?", "Can I park my car inside?", "Is there motorcycle parking?", "Parking fee?",
    "Where can the school bus park?", "Is there parking for PWDs?", "Is the parking area big?", "Parking available?",
    "Where should our driver drop us off?", "Is there a drop-off area?", "Can I park overnight?", "Where is the parking?",
    "May parking ba?", "Saan pwedeng mag-park?", "Magkano ang parking?", "Libre ba ang parking?", "May paradahan ba?",
    "Saan magpaparada ng bus?", "Saan ang parking ng motor?", "May parking po ba para sa kotse?",
    "Saan kami ibababa ng driver?", "Saan ang paradahan?", "May bayad ba ang parking?", "Pwede ba mag-park sa loob?",
]

# v7: counting questions ("How many tigers?", "Ilan ang facilities?") get their own intents, so they are
# answered with a number from the database instead of a description, a location or a refusal
T["ANIMAL_COUNT"] = [
    "How many animals are in the zoo?", "How many animals are there?", "How many animals does Manila Zoo have?",
    "How many animals live here?", "Total number of animals?", "What is the total number of animals in the zoo?",
    "Number of animals in Manila Zoo?", "How many species are there?", "How many kinds of animals are there?",
    "How many different animals can I see?", "Animal count?", "How many animals do you have in total?",
    "How many {a} are there?", "How many {a} are in the zoo?", "How many {a} does the zoo have?",
    "How many {a} are in Manila Zoo?", "How many {a} live here?", "How many {a} can I see?", "how many {a}",
    "Number of {a} in the zoo?", "Count of {a}?", "Do you have many {a}?", "How many {a} do you have?",
    "Are there a lot of {a} here?", "How many {za} are in the {ex}?", "How many animals are in the {ex}?",
    "How many birds are in the aviary?", "How many reptiles do you have?", "How many mammals are in the zoo?",
    "How many endangered animals are there?", "How many monkeys are in the Primates?", "How many big cats do you have?",
    "Ilan ang hayop sa zoo?", "Ilan ang mga hayop dito?", "Ilan lahat ang hayop sa Manila Zoo?", "Ilan ang animals sa zoo?",
    "Ilang hayop ang meron kayo?", "Ilang klase ng hayop ang nandito?", "Ilang species ang meron dito?",
    "Gaano karami ang hayop sa zoo?", "Ilan ang {af} sa zoo?", "Ilang {af} ang meron?", "Ilan ang {af} dito?",
    "Ilan po ang {af} ninyo?", "Marami bang {af} dito?", "Ilan ang {a} sa Manila Zoo?", "Ilan yung {a} dito?",
    "Ilang {a} ang meron kayo?", "Ilan ang hayop sa {ex}?", "Ilan ang ibon sa aviary?", "Ilan ang ahas dito?",
    "Ilan ang nanganganib na hayop?", "How many ang animals dito?", "Ilan ba lahat ng animals?", "ilan ang {a}",
    "May ilang {a} dito?", "Ilang animals ang nasa {ex}?", "How many {af} ang meron?",
]
T["FACILITY_COUNT"] = [
    "How many facilities are there?", "How many facilities does the zoo have?", "How many facilities are in Manila Zoo?",
    "What facilities are available?", "What facilities do you have?", "What facilities are in the zoo?",
    "List all the facilities", "Show me the facilities", "What amenities are there?", "What amenities do you have?",
    "Number of facilities?", "Total facilities in the zoo?", "What buildings are in the zoo?", "Facilities list please",
    "How many restrooms are there?", "How many comfort rooms are there?", "How many CRs are in the zoo?",
    "How many food stalls are there?", "How many places to eat are there?", "How many restaurants are in the zoo?",
    "How many first aid stations are there?", "How many {f}s are there?", "How many {f}s does the zoo have?",
    "How many toilets are in the zoo?", "What visitor facilities can I use?", "What public facilities are there?",
    "Does the zoo have many facilities?", "How many fountains are there?", "How many guard houses are there?",
    "Ilan ang facilities?", "Ilan ang facilities sa Manila Zoo?", "Ilan ang pasilidad sa zoo?", "Ilang pasilidad ang meron?",
    "Anong mga pasilidad ang meron?", "Anong mga facilities ang available?", "Ano-ano ang mga pasilidad dito?",
    "Ilista ang mga pasilidad", "Ilan lahat ang facilities?", "Ilan ang CR?", "Ilang CR ang meron?", "Ilan ang banyo dito?",
    "Ilan ang kainan sa zoo?", "Ilang kainan ang meron?", "Ilan ang {ff} dito?", "Ilang {ff} ang meron sa zoo?",
    "Anong facilities meron kayo?", "Ano ang mga amenities dito?", "Ilan ang first aid station?", "Ilan yung CR dito?",
    "How many facilities ang meron?", "What facilities ang available dito?", "Ilan po ang comfort room?",
]

# Contrast pairs: near-identical wording, different intents (the defense failures and the
# confusing pairs called out in the brief). Each is added a few times, with and without noise.
CONTRAST = [
    ("Magkano ang ticket bukas?", "TICKET_PRICE"), ("Bukas ba ang zoo bukas?", "OPERATING_HOURS"),
    ("Magkano ang tickets ngayon?", "TICKET_PRICE"), ("Bukas ba ngayon?", "OPERATING_HOURS"),
    ("How much is the ticket on Monday?", "TICKET_PRICE"), ("Is the zoo open on Monday?", "OPERATING_HOURS"),
    ("What time does the ticket booth open?", "OPERATING_HOURS"), ("How much are tickets at the booth?", "TICKET_PRICE"),
    ("Ticket price and opening time?", "TICKET_PRICE"), ("Magkano at anong oras?", "TICKET_PRICE"),
    ("Magkano ang entrance sa Sabado?", "TICKET_PRICE"), ("Anong oras bukas sa Sabado?", "OPERATING_HOURS"),
    ("Is it free on Wednesdays?", "TICKET_DISCOUNT"), ("Is it open on Wednesdays?", "OPERATING_HOURS"),
    ("Where is the dog?", "ANIMAL_LOCATION"), ("Where does the dog live in the wild?", "ANIMAL_HABITAT"),
    ("Where is the lion?", "ANIMAL_LOCATION"), ("Where does the lion live?", "ANIMAL_HABITAT"),
    ("Where can I see the eagle?", "ANIMAL_LOCATION"), ("Where do eagles come from?", "ANIMAL_HABITAT"),
    ("Nasaan ang aso?", "ANIMAL_LOCATION"), ("Saan nakatira ang aso sa kalikasan?", "ANIMAL_HABITAT"),
    ("Where is the tiger?", "ANIMAL_LOCATION"), ("Tell me about the tiger", "ANIMAL_INFORMATION"),
    ("Where are the snakes?", "ANIMAL_LOCATION"), ("Are the snakes venomous?", "ANIMAL_CHARACTERISTICS"),
    ("Where is the restroom?", "FACILITY_LOCATION"), ("Where is the zebra?", "ANIMAL_LOCATION"),
    ("Where is the food court?", "FACILITY_LOCATION"), ("Where is the aviary?", "ANIMAL_LOCATION"),
    ("Is there a restroom near the lion?", "FACILITY_LOCATION"), ("Is there a lion near the restroom?", "ANIMAL_LOCATION"),
    ("Saan ang CR?", "FACILITY_LOCATION"), ("Saan ang leon?", "ANIMAL_LOCATION"),
    ("How do I get to the aviary?", "NAVIGATION"), ("What is in the aviary?", "EXHIBIT_INFORMATION"),
    ("How do I get to the zoo?", "ZOO_LOCATION"), ("How do I get to the restroom?", "NAVIGATION"),
    ("What is Manila Zoo?", "GENERAL_ZOO_INQUIRY"), ("Where is Manila Zoo?", "ZOO_LOCATION"),
    ("How big is the zoo?", "GENERAL_ZOO_INQUIRY"), ("How far is the aviary?", "NAVIGATION"),
    ("Can I bring my dog?", "VISITOR_GUIDELINES"), ("Where is the dog?", "ANIMAL_LOCATION"),
    ("Do you have dogs?", "ANIMAL_LOCATION"), ("Are dogs allowed?", "VISITOR_GUIDELINES"),
    ("Pwede bang magdala ng aso?", "VISITOR_GUIDELINES"), ("May aso ba dito?", "ANIMAL_LOCATION"),
    ("What does the dog eat?", "ANIMAL_DIET"), ("How big is the dog?", "ANIMAL_CHARACTERISTICS"),
    ("Do you have wheelchairs?", "VISITOR_SERVICES"), ("Where can I get a wheelchair?", "VISITOR_SERVICES"),
    ("Where is the parking?", "PARKING"), ("Where is the exit?", "FACILITY_LOCATION"),
    ("What time is the lion fed?", "ANIMAL_DIET"), ("What time does the zoo open?", "OPERATING_HOURS"),
    ("When is the feeding show?", "EVENTS"), ("When is the zebra fed?", "ANIMAL_DIET"),
    ("Where is the nearest LRT?", "UNKNOWN_OR_UNSUPPORTED"), ("Where is the nearest restroom?", "FACILITY_LOCATION"),
    ("What animals are in the zoo?", "EXHIBIT_INFORMATION"), ("What animal is the capybara?", "ANIMAL_INFORMATION"),
    # v7: counting vs describing / locating / listing / other "how many" questions
    ("How many tigers are in the zoo?", "ANIMAL_COUNT"), ("Tell me about the tiger", "ANIMAL_INFORMATION"),
    ("How many tigers are there?", "ANIMAL_COUNT"), ("Where are the tigers?", "ANIMAL_LOCATION"),
    ("How many animals are in the aviary?", "ANIMAL_COUNT"), ("What animals are in the aviary?", "EXHIBIT_INFORMATION"),
    ("How many animals are there?", "ANIMAL_COUNT"), ("What animals are there?", "EXHIBIT_INFORMATION"),
    ("Ilan ang hayop sa zoo?", "ANIMAL_COUNT"), ("Anong mga hayop ang meron?", "EXHIBIT_INFORMATION"),
    ("Ilan ang leon?", "ANIMAL_COUNT"), ("Nasaan ang leon?", "ANIMAL_LOCATION"),
    ("Ilang taon nabubuhay ang leon?", "ANIMAL_INFORMATION"), ("How many years do lions live?", "ANIMAL_INFORMATION"),
    ("How many kilos is the lion?", "ANIMAL_CHARACTERISTICS"), ("Ilang kilo ang leon?", "ANIMAL_CHARACTERISTICS"),
    ("How many legs does an ostrich have?", "ANIMAL_CHARACTERISTICS"), ("How many ostriches are there?", "ANIMAL_COUNT"),
    ("How many hours do we need to see the zoo?", "GENERAL_ZOO_INQUIRY"), ("How many hectares is the zoo?", "GENERAL_ZOO_INQUIRY"),
    ("How much is the ticket?", "TICKET_PRICE"), ("How many tickets do I need for my family?", "TICKET_PRICE"),
    ("How many facilities are there?", "FACILITY_COUNT"), ("Where is the restroom?", "FACILITY_LOCATION"),
    ("How many restrooms are there?", "FACILITY_COUNT"), ("Is there a restroom near the aviary?", "FACILITY_LOCATION"),
    ("Ilan ang CR?", "FACILITY_COUNT"), ("Saan ang CR?", "FACILITY_LOCATION"),
    ("What facilities are available?", "FACILITY_COUNT"), ("Are wheelchairs available?", "VISITOR_SERVICES"),
    ("Ilan ang facilities?", "FACILITY_COUNT"), ("Saan ang first aid?", "FACILITY_LOCATION"),
    ("How many minutes to walk to the aviary?", "NAVIGATION"), ("How many exhibits are there?", "EXHIBIT_INFORMATION"),

]

# â”€â”€â”€ Typing noise â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

SHORTHAND = {"where": ["wer", "wher", "were"], "what": ["wat", "wht"], "the": ["teh", "d"], "how": ["hw"],
             "please": ["pls", "plz"], "saan": ["san", "sn"], "nasaan": ["nasan", "nsaan"], "magkano": ["mgkano", "mkano"],
             "paano": ["pano", "pno"], "ticket": ["tiket", "tickt"], "tickets": ["tikets", "tix"], "you": ["u"],
             "ang": ["ung"], "yung": ["ung"], "ba": ["b"], "anong": ["anu", "anung"], "restroom": ["restrom", "rest room"]}


def typo(word: str) -> str:
    if len(word) < 5 or not word.isalpha():
        return word
    i = random.randrange(1, len(word) - 1)
    kind = random.random()
    if kind < 0.4:
        return word[:i] + word[i + 1:]                      # missing letter
    if kind < 0.7:
        return word[:i] + word[i + 1] + word[i] + word[i + 2:]  # swapped letters
    return word[:i] + word[i] + word[i:]                    # doubled letter


def noisy(text: str) -> str:
    words = text.split()
    out = []
    for w in words:
        core = re.sub(r"[^\w'-]", "", w).lower()
        if core in SHORTHAND and random.random() < 0.5:
            out.append(pick(SHORTHAND[core]))
        elif random.random() < 0.15:
            out.append(typo(w))
        else:
            out.append(w)
    s = " ".join(out)
    if random.random() < 0.6:
        s = s.lower()
    if random.random() < 0.6:
        s = re.sub(r"[?.!,]", "", s)
    return s.strip()


def normalize_key(s: str) -> str:
    return re.sub(r"\s+", " ", s.strip().lower())


# â”€â”€â”€ Legacy sentences (data/train.csv), relabelled where unambiguous â”€â”€â”€â”€â”€â”€â”€â”€â”€

DIET = re.compile(r"\b(eat|eats|diet|food|feed|fed|feeding|kain|kinakain|pagkain|pakain|carnivore|herbivore)\b", re.I)
HABITAT = re.compile(r"\b(habitat|live in the wild|native|come from|comes from|tirahan|nakatira|naninirahan|galing)\b", re.I)
CHARS = re.compile(r"\b(big|heavy|weigh|weight|tall|long is|look like|looks|color|colour|fast|dangerous|venomous|poisonous|size|laki|bigat|taas|itsura|kulay|delikado|makamandag)\b", re.I)
DISCOUNT = re.compile(r"\b(discount|diskwento|free|libre|senior|pwd|student|estudyante|osca)\b", re.I)
RULES = re.compile(r"\b(bring|allowed|allow|bawal|pwede|puwede|smok|pets?|rules?|patakaran|feed the animals|magdala)\b", re.I)
SERVICES = re.compile(r"\b(wheelchair|stroller|locker|wifi|tour|reserv|refund|contact|email|facebook|gcash|card|online)\b", re.I)
HISTORY = re.compile(r"\b(history|kasaysayan|founded|built|itinayo|how old|ilang taon na|how big)\b", re.I)
COUNT = re.compile(r"\b(how many|ilan|ilang|number of|total)\b(?!.*\b(years?|taon|kilos?|kg|hours?|oras|minutes?|minuto|legs?|hectares?)\b)", re.I)
FACILITY_WORDS = re.compile(r"\b(facilit\w*|pasilidad|amenit\w*|restrooms?|toilets?|cr|comfort rooms?|banyo|kainan|food stalls?|first aid)\b", re.I)
# Any animal word from the slot lists (zoo or not): an "out_of_scope" row naming one is a mislabelled
# animal question ("Where is the dog?" asks where the dog is), so it is dropped, not trained on
# Head words only ("macaque", not "japanese"); "python" is also a programming language, so it is left out
ANIMAL_WORD = re.compile(r"\b(" + "|".join(sorted({re.escape(e.lower().split()[-1]) for e in ZOO_ANIMALS_EN + NOT_IN_ZOO_EN + ANIMALS_FIL
                                                    if len(e.split()[-1]) >= 3} - {"python"}, key=len, reverse=True)) + r")\b", re.I)
EXHIBIT_Q = re.compile(r"\b(what('?s| is| are) (in|inside)|ano ang nasa|what animals|anong mga hayop|list)\b", re.I)


def relabel(text: str, old: str) -> str | None:
    # Counting questions, whatever they were labelled before
    if COUNT.search(text) and old in ("general", "animal_info", "animal_location", "facilities"):
        return "FACILITY_COUNT" if FACILITY_WORDS.search(text) else "ANIMAL_COUNT"
    if old == "out_of_scope" and ANIMAL_WORD.search(text) and not re.search(r"\b(zoo|park)s?\b.*\b(avilon|singapore|zoobic|baluarte|paradizoo|other|ibang)\b|\b(avilon|singapore|zoobic|baluarte|paradizoo)\b", text, re.I):
        return None
    if old == "greeting":
        return "GREETINGS"
    if old == "zoo_hours":
        return "OPERATING_HOURS"
    if old == "parking":
        return "PARKING"
    if old == "events":
        return "EVENTS"
    if old == "emergency":
        return "EMERGENCY"
    if old == "out_of_scope":
        # "How do I get to Manila Zoo" is now ZOO_LOCATION; drop those rather than teach the old label
        return None if re.search(r"manila zoo|\bzoo\b", text, re.I) and re.search(r"get to|pumunta|papunta|address|where is", text, re.I) else "UNKNOWN_OR_UNSUPPORTED"
    if old == "navigation":
        return "NAVIGATION"
    if old == "facilities":
        return "VISITOR_SERVICES" if SERVICES.search(text) else "FACILITY_LOCATION"
    if old == "animal_location":
        return "EXHIBIT_INFORMATION" if EXHIBIT_Q.search(text) else "ANIMAL_LOCATION"
    if old == "tickets":
        return "TICKET_DISCOUNT" if DISCOUNT.search(text) and not re.search(r"how much|magkano", text, re.I) else "TICKET_PRICE"
    if old == "animal_info":
        hits = [name for name, rx in (("ANIMAL_DIET", DIET), ("ANIMAL_HABITAT", HABITAT), ("ANIMAL_CHARACTERISTICS", CHARS)) if rx.search(text)]
        if len(hits) > 1:
            return None                                      # asks two things: ambiguous, dropped
        if hits:
            return hits[0]
        return "EXHIBIT_INFORMATION" if EXHIBIT_Q.search(text) else "ANIMAL_INFORMATION"
    if old == "general":
        if RULES.search(text):
            return "VISITOR_GUIDELINES"
        if SERVICES.search(text):
            return "VISITOR_SERVICES"
        if HISTORY.search(text):
            return "GENERAL_ZOO_INQUIRY"
        return None                                          # too mixed to relabel safely
    return None


def main() -> None:
    rows: list[tuple[str, str]] = []
    seen: set[str] = set()

    def add(text: str, intent: str) -> bool:
        key = normalize_key(text)
        if not key or key in seen:
            return False
        seen.add(key)
        rows.append((text, intent))
        return True

    for text, intent in CONTRAST:
        add(text, intent)
        for _ in range(2):
            add(noisy(text), intent)

    for intent, templates in T.items():
        made, tries = 0, 0
        while made < PER_INTENT and tries < PER_INTENT * 30:
            tries += 1
            text = fill(pick(templates))
            if random.random() < 0.25:
                text = noisy(text)
            made += add(text, intent)
        # Every template at least once, clean, so none is left out by chance
        for t in templates:
            add(fill(t), intent)

    legacy_used = Counter()
    legacy_dropped = 0
    with open(HERE / "train.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            new = relabel(r["text"].strip(), r["intent"].strip())
            if new is None:
                legacy_dropped += 1
                if r["intent"].strip() == "out_of_scope":
                    print(f"  dropped (old out_of_scope label conflicts with the new intents): {r['text'].strip()!r}")
                continue
            if add(r["text"].strip(), new):
                legacy_used[new] += 1

    random.shuffle(rows)
    out = HERE / "train_v7.csv"
    with open(out, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["text", "intent"])
        w.writerows(rows)

    counts = Counter(i for _, i in rows)
    print(f"Wrote {len(rows)} sentences to {out}")
    print(f"Legacy rows reused: {sum(legacy_used.values())}, dropped as ambiguous: {legacy_dropped}")
    for intent in sorted(counts):
        print(f"  {intent:24} {counts[intent]:4}  (legacy {legacy_used[intent]})")


if __name__ == "__main__":
    main()
