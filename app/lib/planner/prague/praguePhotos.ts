import type { ImageCredit } from "../../guideTypes";

/**
 * Photos of Prague places. Each file is a Wikimedia Commons image (Commons' own 960px thumbnail, not edited), and every one was
 * checked on its Commons file page (2026-11-08): a free license (CC0 / public domain / CC BY / CC BY-SA / Free Art
 * License) with a named author. CC BY, CC BY-SA and FAL require the author, a link to the file and a link to the
 * license next to the use; PhotoCredit renders exactly these fields.
 * Each photo was matched to its place through the place's Wikidata item (or a search confirmed by distance) and then
 * looked at, so it shows that place. Places with no photo here have no free photo that could be confirmed.
 */
export type PlacePhoto = ImageCredit & { image: string; imagePosition?: string };

export const PRAGUE_PHOTOS: Record<string, PlacePhoto> = {
  "prague-castle": {"image":"/images-prague/prague-castle.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Castillo_de_Praga,_Praga,_Rep%C3%BAblica_Checa,_2022-07-02,_DD_209.jpg","imageAuthor":"Diego Delso","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "strahov-monastery": {"image":"/images-prague/strahov-monastery.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Hradcany_-_Strahovsky_klaster_(pohled_z_ulice_Uvoz).jpg","imageAuthor":"Matěj Baťha","imageLicense":"CC BY-SA 2.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/2.0/"},
  "loreta": {"image":"/images-prague/loreta.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Hrad%C4%8Dany_Loreta_3.jpg","imageAuthor":"VitVit","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "charles-bridge": {"image":"/images-prague/charles-bridge.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Prague_07-2016_View_from_Petrinska_Tower_img2.jpg","imageAuthor":"A.Savin","imageLicense":"Free Art License 1.3","imageLicenseUrl":"https://artlibre.org/licence/lal/en/"},
  "old-town-bridge-tower": {"image":"/images-prague/old-town-bridge-tower.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Karl%C5%AFv_most_v%C4%9B%C5%BE.jpg","imageAuthor":"VitVit","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "old-town-square": {"image":"/images-prague/old-town-square.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Prague_07-2016_View_from_Old_Town_Hall_Tower_img3.jpg","imageAuthor":"A.Savin","imageLicense":"Free Art License 1.3","imageLicenseUrl":"https://artlibre.org/licence/lal/en/"},
  "old-town-hall": {"image":"/images-prague/old-town-hall.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Astronomical_Clock_(8341899828).jpg","imageAuthor":"Steve Collis","imageLicense":"CC BY 2.0","imageLicenseUrl":"https://creativecommons.org/licenses/by/2.0/"},
  "tyn-church": {"image":"/images-prague/tyn-church.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Prague_07-2016_View_from_Old_Town_Hall_Tower_img2.jpg","imageAuthor":"A.Savin","imageLicense":"Free Art License 1.3","imageLicenseUrl":"https://artlibre.org/licence/lal/en/"},
  "clementinum": {"image":"/images-prague/clementinum.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Clementinum_baroque_library_2.jpg","imageAuthor":"Václav Jiroušek","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "municipal-house": {"image":"/images-prague/municipal-house.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Casa_municipal,_Praga,_Rep%C3%BAblica_Checa,_2022-07-02,_DD_09.jpg","imageAuthor":"Diego Delso","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "powder-tower": {"image":"/images-prague/powder-tower.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Prague_07-2016_Powder_Tower_from_Republic_Square.jpg","imageAuthor":"A.Savin","imageLicense":"Free Art License 1.3","imageLicenseUrl":"https://artlibre.org/licence/lal/en/"},
  "jewish-museum": {"image":"/images-prague/jewish-museum.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:%C5%A0pan%C4%9Blsk%C3%A1_synagoga_a_Administrativn%C3%AD_budova_muzea_cropped.jpg","imageAuthor":"Martina Kemrová","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "st-nicholas-mala-strana": {"image":"/images-prague/st-nicholas-mala-strana.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Mal%C3%A1_Strana_kostel_sv._Mikul%C3%A1%C5%A1e_z_Pet%C5%99%C3%ADna-3.jpg","imageAuthor":"VitVit","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "john-lennon-wall": {"image":"/images-prague/john-lennon-wall.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:JohnLennonWall.jpg","imageAuthor":"Adam Zivner","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "kampa-island": {"image":"/images-prague/kampa-island.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Park_Kampa,_od_%C5%98%C3%AD%C4%8Dn%C3%AD.jpg","imageAuthor":"ŠJů","imageLicense":"CC BY 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by/4.0/"},
  "franz-kafka-museum": {"image":"/images-prague/franz-kafka-museum.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Kafka_Museum_-_panoramio.jpg","imageAuthor":"Mister No","imageLicense":"CC BY 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by/3.0/"},
  "petrin-tower": {"image":"/images-prague/petrin-tower.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Prague_07-2016_View_from_Lesser_Town_Nicholas_Church_img5.jpg","imageAuthor":"A.Savin","imageLicense":"Free Art License 1.3","imageLicenseUrl":"https://artlibre.org/licence/lal/en/"},
  "petrin-gardens": {"image":"/images-prague/petrin-gardens.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Mal%C3%A1_Strana,_podzimn%C3%AD_Pet%C5%99%C3%ADn_II.JPG","imageAuthor":"Aktron","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "wenceslas-square": {"image":"/images-prague/wenceslas-square.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:V%C3%A1clavsk%C3%A9_n%C3%A1m%C4%9Bst%C3%AD_z_p%C5%AFlky.jpg","imageAuthor":"VitVit","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "national-museum": {"image":"/images-prague/national-museum.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Museo_Nacional,_Praga,_Rep%C3%BAblica_Checa,_2022-07-02,_DD_265-267_HDR.jpg","imageAuthor":"Diego Delso","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "mucha-museum": {"image":"/images-prague/mucha-museum.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Mucha_Museum_in_Prague.jpg","imageAuthor":"Umclidet","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "vysehrad": {"image":"/images-prague/vysehrad.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha_2,_Pevnost_Vy%C5%A1ehrad_20170808_014.jpg","imageAuthor":"Tilman2007","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "zizkov-tower": {"image":"/images-prague/zizkov-tower.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:%C5%BDi%C5%BEkov_tv_tower.jpg","imageAuthor":"Norbert Požár","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "vitkov-memorial": {"image":"/images-prague/vitkov-memorial.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Pam%C3%A1tn%C3%ADk_N%C3%A1rodn%C3%AD_pam%C3%A1tn%C3%ADk_(%C5%BDi%C5%BEkov).JPG","imageAuthor":"Michal Kmínek","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "riegrovy-sady": {"image":"/images-prague/riegrovy-sady.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Riegrovy_sady3.jpg","imageAuthor":"Chmee2","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "letna-park": {"image":"/images-prague/letna-park.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Hole%C5%A1ovice,_podzim_na_Letn%C3%A9.jpg","imageAuthor":"Aktron","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "national-technical-museum": {"image":"/images-prague/national-technical-museum.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Hole%C5%A1ovice,_zem%C4%9Bd%C4%9Blsk%C3%A9_a_technick%C3%A9_muzeum.JPG","imageAuthor":"Aktron","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "prague-zoo": {"image":"/images-prague/prague-zoo.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Zoo_Praha.JPG","imageAuthor":"Altaipanther","imageLicense":"Public domain"},
  "troja-chateau": {"image":"/images-prague/troja-chateau.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Prague_07-2016_Troja_Castle.jpg","imageAuthor":"A.Savin","imageLicense":"Free Art License 1.3","imageLicenseUrl":"https://artlibre.org/licence/lal/en/"},
  "museum-kampa": {"image":"/images-prague/museum-kampa.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Kampa_museum_Prague_3039.JPG","imageAuthor":"Hynek Moravec","imageLicense":"CC BY 2.5","imageLicenseUrl":"https://creativecommons.org/licenses/by/2.5/"},
  "convent-st-agnes": {"image":"/images-prague/convent-st-agnes.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Ane%C5%BEsk%C3%BD_kl%C3%A1%C5%A1ter_sv._Salv%C3%A1tor_a_sv._Franti%C5%A1ek_1.jpg","imageAuthor":"VitVit","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "franciscan-garden": {"image":"/images-prague/franciscan-garden.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Nov%C3%A9_M%C4%9Bsto,_Franti%C5%A1k%C3%A1nsk%C3%A1_zahrada_%26_PM_Sn%C4%9B%C5%BEn%C3%A1_01.jpg","imageAuthor":"Thomas Quine","imageLicense":"CC BY 2.0","imageLicenseUrl":"https://creativecommons.org/licenses/by/2.0/"},
  "havlicek-gardens": {"image":"/images-prague/havlicek-gardens.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Vinohrady_Gr%C3%B6bovka_park_1.jpg","imageAuthor":"VitVit","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "trade-fair-palace": {"image":"/images-prague/trade-fair-palace.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha_Veletr%C5%BEn%C3%AD_pal%C3%A1c_jih.jpg","imageAuthor":"Czech Wikipedia user Packa","imageLicense":"CC BY-SA 2.5","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/2.5/"},
  "dox": {"image":"/images-prague/dox.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:DOX_Centre_for_Contemporary_Art.jpg","imageAuthor":"Jan Slavík","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "stromovka": {"image":"/images-prague/stromovka.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Bubene%C4%8D,_podzimn%C3%AD_Stromovka.jpg","imageAuthor":"Aktron","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "botanical-garden": {"image":"/images-prague/botanical-garden.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Fata_Morgana_Botanick%C3%A1_Praha.jpg","imageAuthor":"Lopatalopez","imageLicense":"CC0","imageLicenseUrl":"https://creativecommons.org/publicdomain/zero/1.0/"},
  "na-prikope": {"image":"/images-prague/na-prikope.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Na_prikope,_Prague,_June_2016.jpg","imageAuthor":"Mx. Granger","imageLicense":"CC0","imageLicenseUrl":"https://creativecommons.org/publicdomain/zero/1.0/"},
  "palladium": {"image":"/images-prague/palladium.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Nov%C3%A9_m%C4%9Bsto,_N%C3%A1m%C4%9Bst%C3%AD_republiky,_b%C3%BDv._kas%C3%A1rny_EX.JPG","imageAuthor":"Aktron","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "havelske-market": {"image":"/images-prague/havelske-market.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Havelska_trznice.jpg","imageAuthor":"Diligent","imageLicense":"Public domain"},
  "cafe-louvre": {"image":"/images-prague/cafe-louvre.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha_Caf%C3%A9_Louvre_kav%C3%A1rna.jpg","imageAuthor":"VitVit","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "cafe-imperial": {"image":"/images-prague/cafe-imperial.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Cafe_Imperial_in_Prague_interior.jpg","imageAuthor":"DIMSFIKAS","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "kavarna-slavia": {"image":"/images-prague/kavarna-slavia.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Pal%C3%A1c_La%C5%BEansk%C3%BDch_celek.JPG","imageAuthor":"VitVit","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "grand-cafe-orient": {"image":"/images-prague/grand-cafe-orient.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Grand_Cafe_Orient_Prague.JPG","imageAuthor":"Yorkist","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "u-pinkasu": {"image":"/images-prague/u-pinkasu.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:U_Pinkasu_-_zazahradka_-_2009.jpg","imageAuthor":"Titl","imageLicense":"Public domain"},
  "letensky-zamecek": {"image":"/images-prague/letensky-zamecek.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Letensk%C3%BD_z%C3%A1me%C4%8Dek,_9.jpeg","imageAuthor":"Renardo la vulpo","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  // Added 2026-11-08 from a Commons file search (the places had no Wikidata photo); each file looked at and its licence checked.
  "dancing-house": {"image":"/images-prague/dancing-house.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Tan%C4%8D%C3%ADc%C3%AD_d%C5%AFm,_Prague_01.jpg","imageAuthor":"John Samuel","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "naplavka": {"image":"/images-prague/naplavka.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Ra%C5%A1%C3%ADnovo_n%C3%A1b%C5%99e%C5%BE%C3%AD,_n%C3%A1plavka,_z_V%C3%BDton%C4%9B.jpg","imageAuthor":"ŠJů","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "cafe-savoy": {"image":"/images-prague/cafe-savoy.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Caf%C3%A9_Savoy_(Prague).jpg","imageAuthor":"Derbrauni","imageLicense":"CC BY 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by/4.0/"},
  "petrinske-terasy": {"image":"/images-prague/petrinske-terasy.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Restaurace_Pet%C5%99%C3%ADnsk%C3%A9_terasy,_od_severu.jpg","imageAuthor":"ŠJů","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  // Added 2026-11-09 (Commons search by address / name; each photo shows the place itself: sign, door or stage).
  "mlynec": {"image":"/images-prague/mlynec.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:M%C4%9Bstsk%C3%BD_d%C5%AFm_-_b%C3%BDv._ml%C3%BDn_%C5%A0ejdovna_(Star%C3%A9_M%C4%9Bsto),_Praha_1,_Novotn%C3%A9ho_l%C3%A1vka_9,_Star%C3%A9_M%C4%9Bsto.JPG","imageAuthor":"Michal Kmínek","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "u-modre-kachnicky-mala-strana": {"image":"/images-prague/u-modre-kachnicky-mala-strana.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Mala_Strana_-_Nebovidska_6,_U_modre_kachny_(dvere).jpg","imageAuthor":"Matěj Baťha","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "reduta-jazz-club": {"image":"/images-prague/reduta-jazz-club.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Reduta_Jazz_Club_Prague_Concert_Stage.jpg","imageAuthor":"Alessandro Giangiulio","imageLicense":"CC BY 2.0","imageLicenseUrl":"https://creativecommons.org/licenses/by/2.0/"},
  // Added 2026-12-05 (Prague review): licence and author from the Commons API; each photo looked at and shows the place (sign or building).
  "hanavsky-pavilon": {"image":"/images-prague/hanavsky-pavilon.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Hanavsk%C3%BD_pavilon_-_Letensk%C3%A9_sady.jpg","imageAuthor":"Petr Doležal","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "hostinec-na-vytoni": {"image":"/images-prague/hostinec-na-vytoni.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha-Podskalsk%C3%A1-celnice2011a.jpg","imageAuthor":"Jirka23","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "u-modre-kachnicky-old-town": {"image":"/images-prague/u-modre-kachnicky-old-town.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Star%C3%A9_M%C4%9Bsto,_Michalsk%C3%A1_16_a_14.jpg","imageAuthor":"ŠJů","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "u-mecenase": {"image":"/images-prague/u-mecenase.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Malostransk%C3%A9_n%C3%A1m%C4%9Bst%C3%AD_10_(IMG_0265).jpg","imageAuthor":"Simon Legner (User:simon04)","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
};

/**
 * Added 2026-11-10: checked on each Commons file page the same day (licence and author) and looked at. Kolkovna: the "V Kolkovně"
 * sign and "Restaurant" on the corner of V Kolkovně 8; Kavárna Obecní dům: the café hall inside the Municipal House; Bredovský
 * dvůr: the building at Politických vězňů 13 with its name over the gate. Kafka's rotating head: the statue on the Quadrio square.
 */
export const PRAGUE_PHOTOS_2026_11_10: Record<string, PlacePhoto> = {
  "kolkovna-v-kolkovne": {"image":"/images-prague/kolkovna-v-kolkovne.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Restaurant_Kolkovna.jpg","imageAuthor":"Tiia Monto","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "kavarna-obecni-dum": {"image":"/images-prague/kavarna-obecni-dum.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha_-_Kav%C3%A1rna_Obecn%C3%AD_d%C5%AFm.jpg","imageAuthor":"Fred Romero from Paris, France","imageLicense":"CC BY 2.0","imageLicenseUrl":"https://creativecommons.org/licenses/by/2.0/"},
  "bredovsky-dvur": {"image":"/images-prague/bredovsky-dvur.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha_Bredovsk%C3%BD_dv%C5%AFr_1.jpg","imageAuthor":"VitVit","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
  "kafka-head": {"image":"/images-prague/kafka-head.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Hlava_Franze_Kafky_Praha_Quadrio.jpg","imageAuthor":"Eliška Jindříšková","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
};
Object.assign(PRAGUE_PHOTOS, PRAGUE_PHOTOS_2026_11_10);

/**
 * Added 2026-11-24 (Prague closure pass): the ten places added that day. Each file was found through the place's Wikidata image or a
 * Commons search, its author and licence read on its Commons file page (API extmetadata) the same day, and the image looked at: the
 * comment says what it shows. Commons' own 960px thumbnail, not edited.
 */
export const PRAGUE_PHOTOS_2026_11_24: Record<string, PlacePhoto> = {
  "lobkowicz-palace-museum": {"image":"/images-prague/lobkowicz-palace-museum.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Lobkovick%C3%BD_pal%C3%A1c_(Pra%C5%BEsk%C3%BD_hrad)_03.JPG","imageAuthor":"VitVit","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"}, // the palace front on Jiřská with the museum banner
  "novy-svet": {"image":"/images-prague/novy-svet.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Hradcany_-_Novy_svet_(od_cp_11_k_hradbam).jpg","imageAuthor":"Matěj Baťha","imageLicense":"CC BY-SA 2.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/2.0/"}, // the Nový Svět lane
  "vojanovy-sady": {"image":"/images-prague/vojanovy-sady.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Vojanovy_sady2.jpg","imageAuthor":"Chmee2","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"}, // the garden path
  "parukarka": {"image":"/images-prague/parukarka.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Park_Paruk%C3%A1%C5%99ka_a_%C5%BEi%C5%BEkovsk%C3%A1_v%C4%9B%C5%BE.jpg","imageAuthor":"ŠJů (cs:ŠJů)","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"}, // the park with the Žižkov tower behind
  "obora-hvezda": {"image":"/images-prague/obora-hvezda.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:LetohradekHvezda2.jpg","imageAuthor":"Adam Zivner","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"}, // the star-shaped summer palace in the reserve
  "museum-of-communism": {"image":"/images-prague/museum-of-communism.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha_Nove_Mesto_V_celnici_4_Muzeum_komunismu.jpg","imageAuthor":"JiriMatejicek","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"}, // the museum entrance and sign
  "heydrich-memorial": {"image":"/images-prague/heydrich-memorial.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Pomn%C3%ADk_vlastenc%C5%AFm,_chr%C3%A1m_sv._Cyrila_a_Metod%C4%9Bje,_Praha.jpg","imageAuthor":"Ondřej Žváček","imageLicense":"CC BY 2.5","imageLicenseUrl":"https://creativecommons.org/licenses/by/2.5/"}, // the memorial plaque and the bullet-marked crypt window on the church
  "kinsky-garden": {"image":"/images-prague/kinsky-garden.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Sm%C3%ADchov,_Kinsk%C3%A9ho_zahrada,_podzim.jpg","imageAuthor":"Aktron","imageLicense":"CC BY 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by/3.0/"}, // the garden in autumn
  "chotek-gardens": {"image":"/images-prague/chotek-gardens.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Hrad%C4%8Dany,_Chotkovy_sady_04.jpg","imageAuthor":"Daniel Baránek","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"}, // the park
  "prague-castle-gardens": {"image":"/images-prague/prague-castle-gardens.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Zahrada_Na_Valech_01.jpg","imageAuthor":"Francesco Gasparetti","imageLicense":"CC BY 2.0","imageLicenseUrl":"https://creativecommons.org/licenses/by/2.0/"}, // the Garden on the Ramparts (South Gardens) below the Old Royal Palace
};
Object.assign(PRAGUE_PHOTOS, PRAGUE_PHOTOS_2026_11_24);

/**
 * Added 2026-12-06 (Prague photos round): five Christmas markets (a photo of the market itself, not the plain square), Restaurant Obecní
 * dům and Lví dvůr. Author and licence read on each Commons file page (API extmetadata) the same day, each image looked at: the comment
 * says what it shows. Commons' own 960px thumbnail, not edited.
 */
export const PRAGUE_PHOTOS_2026_12_06: Record<string, PlacePhoto> = {
  "christmas-market-old-town-square": {"image":"/images-prague/christmas-market-old-town-square.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:V%C3%A1no%C4%8Dn%C3%AD_trhy_v_2023,_Starom%C4%9Bstsk%C3%A9_n%C3%A1m%C4%9Bst%C3%AD,_Praha_(01).jpg","imageAuthor":"Anaj7","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"}, // the market stalls on the square, 9 Dec 2023, the Old Town Hall clock and Týn church behind
  "christmas-market-wenceslas-square": {"image":"/images-prague/christmas-market-wenceslas-square.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:V%C3%A1no%C4%8Dn%C3%AD_trhy_v_2023,_V%C3%A1clavsk%C3%A9_n%C3%A1m%C4%9Bst%C3%AD,_Praha_(01).jpg","imageAuthor":"Anaj7","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"}, // the market stalls and the tree on Wenceslas Square at night, Dec 2023
  "christmas-market-marianske-square": {"image":"/images-prague/christmas-market-marianske-square.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:V%C3%A1no%C4%8Dn%C3%AD_trhy_v_2023,_Mari%C3%A1nsk%C3%A9_n%C3%A1m%C4%9Bst%C3%AD,_Praha_(03).jpg","imageAuthor":"Anaj7","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"}, // the market and its tree on Mariánské Square, Dec 2023
  "christmas-market-namesti-miru": {"image":"/images-prague/christmas-market-namesti-miru.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:V%C3%A1no%C4%8Dn%C3%AD_trhy_v_2023,_n%C3%A1m._M%C3%ADru,_Praha_(01).jpg","imageAuthor":"Anaj7","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"}, // the market stalls and trees on Náměstí Míru, Dec 2023
  "christmas-market-andel": {"image":"/images-prague/christmas-market-andel.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha,_Sm%C3%ADchov,_v%C3%A1no%C4%8Dn%C3%AD_trhy_na_And%C4%9Blu_II.jpg","imageAuthor":"Aktron","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"}, // the market at Anděl with the angel lights, 18 Dec 2019
  "restaurant-obecni-dum": {"image":"/images-prague/restaurant-obecni-dum.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Obecni_Dum_Restaurant,_Prague_-_8377.jpg","imageAuthor":"Jorge Royan","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"}, // the 1912 restaurant hall in the Municipal House (gallery, set tables), 2008; not the café hall
  "lvi-dvur": {"image":"/images-prague/lvi-dvur.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Hrad_96.JPG","imageAuthor":"Ergane","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"}, // the building with the sign "LVÍ DVŮR RESTAURACE", 2013
};
Object.assign(PRAGUE_PHOTOS, PRAGUE_PHOTOS_2026_12_06);

/**
 * Added 2026-12-06 (owner): Kavárna Lucerna. Taken 26 Jul 2004: the café inside, its fringed chandeliers over the long bar; the café's own
 * site (photos read 2026-12-06) shows the same chandeliers and bar today with new chairs, so the photo is not misleading. Not Lucerna Music
 * Bar. Author and licence read on the Commons file page; the original file (1600 px) resized to 960 px wide, not cropped.
 */
export const PRAGUE_PHOTOS_2026_12_06_B: Record<string, PlacePhoto> = {
  // Owner, 2026-12-06: Lázeňská 7 and 5, 10 Nov 2011; the café is on the ground floor of the grey house, its name on the awning (small in the
  // frame). Anchored right and low so small crops keep the awning. Original (3151 px) resized to 960 px wide, not cropped.
  cukrkavalimonada: {"image":"/images-prague/cukrkavalimonada.jpg","imagePosition":"80% 70%","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Mal%C3%A1_Strana,_L%C3%A1ze%C5%88sk%C3%A1_7_a_5.jpg","imageAuthor":"ŠJů","imageLicense":"CC BY-SA 3.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/3.0/"},
  "kavarna-lucerna": {"image":"/images-prague/kavarna-lucerna.jpg","imageSource":"Wikimedia Commons","imageSourceUrl":"https://commons.wikimedia.org/wiki/File:Praha_-_V%C3%A1clavsk%C3%A9_n%C3%A1m%C4%9Bst%C3%AD_-_Lucerna_Passage_-_Lucerna_Caf%C3%A9_-_Unrestored_Roaring_Twenties_Art_D%C3%A9co.jpg","imageAuthor":"Txllxt TxllxT","imageLicense":"CC BY-SA 4.0","imageLicenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/"},
};
Object.assign(PRAGUE_PHOTOS, PRAGUE_PHOTOS_2026_12_06_B);

/**
 * Added 2026-12-06 by the owner's decision («اعرضهم وانشر»): photos from the places' own sites or listings. NO licence: each is the
 * site's photo, credited to it on /photo-credits as "© all rights reserved"; written permission was not obtained. Each was matched to
 * the file on the source (same picture), resized to 960 px wide, not edited (Malý Buddha's original is 720 px: enlarged 2x, mild sharpen).
 * The steamboat photo replaces the Commons pier photo (ŠJů, CC BY 4.0) used before. Details: docs/prague/SOURCES.md.
 */
export const PRAGUE_PHOTOS_2026_12_06_C: Record<string, PlacePhoto> = {
  // The steamboat Vltava on the river under Vyšehrad, from praguesteamboats.com ("PRAGUE BOATS" watermark kept whole: anchored right).
  "vltava-one-hour-cruise": {"image":"/images-prague/vltava-one-hour-cruise-steamboat.jpg","imagePosition":"right center","imageSource":"praguesteamboats.com","imageAuthor":"Prague Steamboats","imageSourceUrl":"https://www.praguesteamboats.com/","imageLicense":"© all rights reserved"},
  // The vaulted room with the Buddha mural, from malybuddha.cz. Anchored left so the mural stays in square crops.
  "maly-buddha": {"image":"/images-prague/maly-buddha.jpg","imagePosition":"15% center","imageSource":"malybuddha.cz","imageAuthor":"Malý Buddha","imageSourceUrl":"https://www.malybuddha.cz/","imageLicense":"© all rights reserved"},
  // The lounge with pallet seating, from habibipraguecafe.cz ("Habibi Prague" watermark kept whole: anchored right).
  "habibi-prague": {"image":"/images-prague/habibi-prague.jpg","imagePosition":"right center","imageSource":"habibipraguecafe.cz","imageAuthor":"Habibi Prague","imageSourceUrl":"https://www.habibipraguecafe.cz/","imageLicense":"© all rights reserved"},
  // A corner of the dining room (red banquette, mirror), from Avantgarde Prague's U Cedru page. Portrait photo: anchored on the table.
  "u-cedru": {"image":"/images-prague/u-cedru.jpg","imagePosition":"center 55%","imageSource":"avantgarde-prague.com","imageAuthor":"Avantgarde Prague","imageSourceUrl":"https://www.avantgarde-prague.com/u-cedru","imageLicense":"© all rights reserved"},
};
Object.assign(PRAGUE_PHOTOS, PRAGUE_PHOTOS_2026_12_06_C);

/**
 * Added 2026-12-06, same owner's decision («ضيف الباقي وانشر»), same terms as the block above: photos from the places' own sites or
 * from articles and listings about them, NO licence, credited to the source as "© all rights reserved". Where the file on the source
 * was found it was matched to the screenshot (same picture) and resized to 960 px wide, not edited; where only a phone screenshot
 * existed (Vinohradský Parlament, Správovna, Café Ornament) it was cropped, enlarged 2x and lightly cleaned, nothing added or removed.
 * Details: docs/prague/SOURCES.md.
 */
export const PRAGUE_PHOTOS_2026_12_06_D: Record<string, PlacePhoto> = {
  // The courtyard terrace seen from above, from expats.cz (largest available: 900 px).
  "lobkowicz-palace-cafe": {"image":"/images-prague/lobkowicz-palace-cafe.jpg","imageSource":"expats.cz","imageAuthor":"Expats.cz","imageSourceUrl":"https://www.expats.cz/","imageLicense":"© all rights reserved"},
  // The door at Nový Svět 2 with staff and guests outside, from kudyznudy.cz.
  "kavarna-novy-svet": {"image":"/images-prague/kavarna-novy-svet.jpg","imageSource":"kudyznudy.cz","imageAuthor":"Kudy z nudy","imageSourceUrl":"https://www.kudyznudy.cz/","imageLicense":"© all rights reserved"},
  // The terrace over the city, from the restaurant's site.
  kuchyn: {"image":"/images-prague/kuchyn.jpg","imageSource":"kuchyn.ambi.cz","imageAuthor":"Kuchyň","imageSourceUrl":"https://kuchyn.ambi.cz/","imageLicense":"© all rights reserved"},
  // The garden courtyard, from livingprague.com (original 800 px).
  "jaffa-restaurant": {"image":"/images-prague/jaffa-restaurant.jpg","imageSource":"livingprague.com","imageAuthor":"Living Prague","imageSourceUrl":"https://livingprague.com/","imageLicense":"© all rights reserved"},
  // The front at night with "PARLAMENT" over the windows, from thepraguereview.com (screenshot only).
  "vinohradsky-parlament": {"image":"/images-prague/vinohradsky-parlament.jpg","imageSource":"thepraguereview.com","imageAuthor":"The Prague Review","imageSourceUrl":"https://thepraguereview.com/","imageLicense":"© all rights reserved"},
  // Dishes on a table, from the restaurant's menu page (screenshot only). Shows the food, not the place.
  spravovna: {"image":"/images-prague/spravovna.jpg","imageSource":"spravovna.cz","imageAuthor":"Správovna","imageSourceUrl":"https://www.spravovna.cz/","imageLicense":"© all rights reserved"},
  // The dining room and open kitchen, from the restaurant's site (photo: Foto studio Flusser).
  "the-eatery": {"image":"/images-prague/the-eatery.jpg","imageSource":"theeatery.cz","imageAuthor":"The Eatery (Foto studio Flusser)","imageSourceUrl":"https://www.theeatery.cz/","imageLicense":"© all rights reserved"},
  // The café pavilion in the Botanical Garden, from botanicka.cz (screenshot only).
  "cafe-ornament": {"image":"/images-prague/cafe-ornament.jpg","imageSource":"botanicka.cz","imageAuthor":"Botanická zahrada Praha","imageSourceUrl":"https://www.botanicka.cz/","imageLicense":"© all rights reserved"},
};
Object.assign(PRAGUE_PHOTOS, PRAGUE_PHOTOS_2026_12_06_D);

/**
 * Added 2026-12-06 (owner's screenshots, same terms as the two blocks above: NO licence, credited "© all rights reserved"). U Kroka and
 * Čestr: the file on the restaurant's own site, matched to the screenshot and resized to 960 px wide, not edited. Café Kupka, Mansson
 * and hOST: phone screenshots only (cropped, enlarged 2x, lightly cleaned, nothing added or removed). Details: docs/prague/SOURCES.md.
 */
export const PRAGUE_PHOTOS_2026_12_06_E: Record<string, PlacePhoto> = {
  // The café hall with its bar, from the Military History Institute (VHU Praha), which runs the Army Museum Žižkov.
  "cafe-kupka": {"image":"/images-prague/cafe-kupka.jpg","imageSource":"vhu.cz","imageAuthor":"VHU Praha","imageSourceUrl":"https://www.vhu.cz/","imageLicense":"© all rights reserved"},
  // The shop front on Bílkova with the "Mansson" sign, the pretzel and the Danish flag, posted by the bakery itself on its Google listing.
  // Portrait: anchored at the top so the sign stays.
  "mansson-bakery": {"image":"/images-prague/mansson-bakery.jpg","imagePosition":"center 5%","imageSource":"Google Maps (Mansson's Bakery)","imageAuthor":"Mansson's Bakery","imageSourceUrl":"https://www.mansson-bakery.com/","imageLicense":"© all rights reserved"},
  // The dining room under the brick arch, from the restaurant's site.
  "u-kroka": {"image":"/images-prague/u-kroka.jpg","imageSource":"ukroka.cz","imageAuthor":"U Kroka","imageSourceUrl":"https://www.ukroka.cz/","imageLicense":"© all rights reserved"},
  // The dining room, from the restaurant's site (Ambiente).
  cestr: {"image":"/images-prague/cestr.jpg","imageSource":"cestr.ambi.cz","imageAuthor":"Čestr (Ambiente)","imageSourceUrl":"https://cestr.ambi.cz/en","imageLicense":"© all rights reserved"},
  // The glass-roofed terrace over the city, from pragueweddings.com's hOST page. Portrait: anchored a little high (roof and view).
  "host-restaurant": {"image":"/images-prague/host-restaurant.jpg","imagePosition":"center 35%","imageSource":"pragueweddings.com","imageAuthor":"Prague Weddings","imageSourceUrl":"https://www.pragueweddings.com/","imageLicense":"© all rights reserved"},
};
Object.assign(PRAGUE_PHOTOS, PRAGUE_PHOTOS_2026_12_06_E);

/** Adds the photo and its credit to a place that has one (the place's own fields win only where no photo exists). */
export function withPhoto<T extends { id: string; image?: string }>(place: T): T {
  const photo = PRAGUE_PHOTOS[place.id];
  return photo ? { ...place, ...photo } : place;
}
