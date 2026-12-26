/**
 * Les tenues des pilotes : un costume complet par pilote, le contre-pied du personnage.
 * Chacune est un pilote entier rhabillé (assets/models/<modèle>.glb, mêmes os que
 * l'original : design/vehicles/blender/tenues/), chargé à sa place (kart3d.ts). La
 * tenue portée par chaque pilote : MenuStateService.wearOutfit.
 */
export interface Outfit {
  /** Gardé dans la sauvegarde et envoyé aux amis en ligne : ne change plus */
  id: string;
  /** Le seul pilote qui la porte */
  driverId: string;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  /** En pièces : de 600 à 1 500, selon l'effet produit */
  price: number;
  /** Son modèle 3D (assets/models, sans « .glb ») */
  model: string;
}

export const OUTFITS: readonly Outfit[] = [
  {
    id: "loki-vacances",
    driverId: "loki",
    name: "Viking en vacances",
    nameEn: "Viking on Holiday",
    description:
      "Chemise à fleurs, bouée canard et casque à cornes : la hache est restée au vestiaire.",
    descriptionEn:
      "Flowery shirt, duck float and horned helmet: the axe stayed in the locker.",
    price: 1500,
    model: "loki-tenue",
  },
  {
    id: "punk-fox-orchestre",
    driverId: "punk-fox",
    name: "Chef d'orchestre",
    nameEn: "Conductor",
    description:
      "Queue-de-pie, nœud papillon et baguette. La crête a juré de bien se tenir.",
    descriptionEn: "Tailcoat, bow tie and baton. The mohawk swore to behave.",
    price: 900,
    model: "punk-fox-tenue",
  },
  {
    id: "turbo-tina-aviatrice",
    driverId: "turbo-tina",
    name: "Aviatrice",
    nameEn: "Aviator",
    description:
      "Blouson de cuir, grosses lunettes, écharpe au vent. Il ne manque que l'avion.",
    descriptionEn:
      "Leather jacket, big goggles, scarf in the wind. Only the plane is missing.",
    price: 900,
    model: "turbo-tina-tenue",
  },
  {
    id: "captain-bolt-chevalier",
    driverId: "captain-bolt",
    name: "Chevalier à piles",
    nameEn: "Battery Knight",
    description:
      "Une armure de fer-blanc et une grosse pile dans le dos. À recharger avant le tournoi.",
    descriptionEn:
      "Tin armour and a big battery on the back. Recharge before jousting.",
    price: 1400,
    model: "captain-bolt-tenue",
  },
  {
    id: "tooney-super-carotte",
    driverId: "tooney",
    name: "Super-Carotte",
    nameEn: "Super Carrot",
    description:
      "Un costume rembourré, une cape verte et une identité secrète que tout le monde connaît.",
    descriptionEn:
      "A padded suit, a green cape and a secret identity that everyone knows.",
    price: 1000,
    model: "tooney-tenue",
  },
  {
    id: "ninja-drift-epouvantail",
    driverId: "ninja-drift",
    name: "Épouvantail peureux",
    nameEn: "Timid Scarecrow",
    description:
      "De la paille plein les manches et un corbeau sur l'épaule, qui n'a pas peur du tout.",
    descriptionEn:
      "Straw up the sleeves and a crow on the shoulder, which is not scared at all.",
    price: 800,
    model: "ninja-drift-tenue",
  },
  {
    id: "hat-trick-valet",
    driverId: "hat-trick",
    name: "Valet de cœur",
    nameEn: "Jack of Hearts",
    description:
      "Une couronne, une tunique à cœurs et le reste du jeu de cartes derrière la nuque.",
    descriptionEn:
      "A crown, a tunic of hearts and the rest of the deck behind the neck.",
    price: 1100,
    model: "hat-trick-tenue",
  },
  {
    id: "luna-star-scaphandre",
    driverId: "luna-star",
    name: "Scaphandrière",
    nameEn: "Deep-Sea Diver",
    description:
      "Casque de cuivre et hublot ouvert. Les étoiles, c'est bien ; les étoiles de mer aussi.",
    descriptionEn:
      "Copper helmet, porthole open. Stars are nice; starfish are too.",
    price: 1400,
    model: "luna-star-tenue",
  },
  {
    id: "nonna-nitro-rock",
    driverId: "nonna-nitro",
    name: "Nonna Rock",
    nameEn: "Rock Nonna",
    description:
      "Cuir clouté, bandana et lunettes noires. Dans le dos, l'écusson du gang des tricoteuses.",
    descriptionEn:
      "Studded leather, bandana and black shades. On the back, the badge of the knitting gang.",
    price: 1000,
    model: "nonna-nitro-tenue",
  },
  {
    id: "rex-rumble-dodo",
    driverId: "rex-rumble",
    name: "Rex au dodo",
    nameEn: "Sleepy Rex",
    description:
      "Pyjama rayé, bonnet à pompon et doudou volcan. Encore cinq minutes, s'il vous plaît.",
    descriptionEn:
      "Striped pyjamas, bobble nightcap and a cuddly volcano. Five more minutes, please.",
    price: 1200,
    model: "rex-rumble-tenue",
  },
  {
    id: "chef-pepper-pompier",
    driverId: "chef-pepper",
    name: "Pompier du piment",
    nameEn: "Chilli Firefighter",
    description:
      "Casque de laiton et lance dans le dos, pour éteindre ses propres recettes.",
    descriptionEn:
      "Brass helmet and a hose on the back, to put out those very own recipes.",
    price: 900,
    model: "chef-pepper-tenue",
  },
  {
    id: "dark-bald-reveil",
    driverId: "dark-bald",
    name: "Commandant au réveil",
    nameEn: "Commander at Dawn",
    description:
      "Robe de chambre à épaulettes et café en équilibre. Conquérir le monde, oui, mais après la tasse.",
    descriptionEn:
      "A dressing gown with epaulettes and a balancing coffee. World conquest can wait for the cup.",
    price: 1300,
    model: "dark-bald-tenue",
  },
  {
    id: "capitaine-fantome-phare",
    driverId: "capitaine-fantome",
    name: "Gardien de phare",
    nameEn: "Lighthouse Keeper",
    description:
      "Ciré jaune, suroît et lanterne à la ceinture. Après tant de naufrages, autant prévenir les autres.",
    descriptionEn:
      "Yellow oilskin, sou'wester and a lantern on the belt. After so many wrecks, better warn the others.",
    price: 1200,
    model: "capitaine-fantome-tenue",
  },
  {
    id: "dj-neon-disco",
    driverId: "dj-neon",
    name: "Disco 78",
    nameEn: "Disco 78",
    description:
      "Pattes d'éléphant, col pointu et boule à facettes sur les épaules. La piste est à qui la prend.",
    descriptionEn:
      "Bell-bottoms, pointed collar and a mirror ball for a head. The dance floor is up for grabs.",
    price: 1500,
    model: "dj-neon-tenue",
  },
];

/**
 * Cette tenue pour ce pilote ; null : la tenue d'origine (rien de choisi, une tenue
 * inconnue de cette version du jeu, ou celle d'un autre pilote)
 */
export function outfitOf(driverId: string, id: unknown): Outfit | null {
  return (
    OUTFITS.find(
      (outfit) => outfit.id === id && outfit.driverId === driverId
    ) ?? null
  );
}

/** Son portrait pour la boutique (256 px, fond transparent) */
export function outfitPortrait(outfit: Outfit): string {
  return `assets/img/outfits/${outfit.driverId}.webp`;
}
