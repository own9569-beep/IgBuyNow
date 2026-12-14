export const groups=[
 {id:'streaming',title:'Streaming et musique',hint:'Films, séries, anime et musique',icon:'play',entries:[
 ['netflix','Netflix','Films et séries','rose'],['spotify','Spotify','Musique','green'],
 ['disney-plus','Disney+','Films et séries','indigo'],['youtube-premium','YouTube Premium','Vidéo','rose'],
 ['prime-video','Prime Video','Films et séries','blue'],['crunchyroll','Crunchyroll','Anime','amber'],
 ['twitch','Twitch','Streaming','purple'],['poppo-live','Poppo Live','Streaming','pink']
 ]},
 {id:'jeux',title:'Jeux',hint:'Des univers à retrouver par jeu',icon:'game',entries:[
 ['ea-sports-fc','EA SPORTS FC','Football','green'],['fortnite','Fortnite','Battle royale','purple'],
 ['roblox','Roblox','Plateforme de jeux','rose'],['gta-online','GTA Online','Action','green'],
 ['genshin-impact','Genshin Impact','RPG','blue'],['honkai-star-rail','Honkai: Star Rail','RPG','purple'],
 ['honkai-nexus-anima','Honkai: Nexus Anima','RPG','indigo'],['zenless-zone-zero','Zenless Zone Zero','Action','amber'],
 ['wuthering-waves','Wuthering Waves','Action','blue'],['neverness-to-everness','Neverness to Everness','RPG','purple'],
 ['pokemon-go','Pokémon GO','Aventure','amber'],['pubg-mobile','PUBG Mobile','Battle royale','amber'],
 ['valorant','Valorant','FPS','rose'],['rainbow-six-siege','Rainbow Six Siege','FPS','blue'],
 ['kingshot','Kingshot','Stratégie','green'],['blood-strike','Blood Strike','FPS','rose'],
 ['clash-of-clans','Clash of Clans','Stratégie','amber'],['ea-fc-mobile','EA SPORTS FC Mobile','Football','green']
 ]},
 {id:'roblox',title:'Univers Roblox',hint:'Les expériences du moment',icon:'blocks',entries:[
 ['steal-a-brainrot','Steal a Brainrot','Roblox','pink'],['blox-fruits','Blox Fruits','Roblox','blue'],
 ['adopt-me','Adopt Me!','Roblox','pink'],['pet-simulator-99','Pet Simulator 99','Roblox','amber'],
 ['murder-mystery-2','Murder Mystery 2','Roblox','rose'],['fisch','Fisch','Roblox','blue'],
 ['rivals','Rivals','Roblox','green'],['royale-high','Royale High','Roblox','pink'],
 ['grand-piece-online','Grand Piece Online','Roblox','indigo'],['anime-dice','Anime Dice','Roblox','purple'],
 ['blockspin','Blockspin','Roblox','amber'],['anime-pixel-legends','Anime Pixel Legends','Roblox','purple']
 ]},
 {id:'logiciels',title:'Outils numériques',hint:'Création, IA et utilitaires',icon:'spark',entries:[
 ['chatgpt','ChatGPT','IA','green'],['claude','Claude','IA','amber'],['gemini','Gemini','IA','blue'],
 ['perplexity','Perplexity','IA','green'],['capcut','CapCut','Montage','blue'],['grok','Grok','IA','indigo'],
 ['nordvpn','NordVPN','Confidentialité','blue'],['canva','Canva','Création','purple']
 ]},
 {id:'cartes',title:'Cartes et recharges',hint:'Univers par plateforme',icon:'gift',entries:[
 ['steam','Steam','Cartes numériques','blue'],['playstation','PlayStation','Cartes numériques','indigo'],
 ['xbox','Xbox','Cartes numériques','green'],['nintendo-eshop','Nintendo eShop','Cartes numériques','rose'],
 ['google-play','Google Play','Cartes numériques','green'],['app-store','App Store','Cartes numériques','blue']
 ]}
];
export const directoryHref='./univers.html';
export const hrefFor=(g,slug)=>directoryHref+'?univers='+encodeURIComponent(g.id)+(slug?'&service='+encodeURIComponent(slug):'');
