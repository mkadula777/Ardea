
const quests = {

  zlecenie_jana: {
    id: 'zlecenie_jana',
    nazwa: 'Zlecenie Jana',

    opis: 'Pomóż mieszkańcom okolicznej wioski pozbyć się niebezpiecznych bestii.',

    npc: 'Starzec Jan',

    cele: [
      {
        id: 'wilki',
        nazwa: 'Pokonaj wilki',
        wymagane: 5
      },
      {
        id: 'niedzwiedzie',
        nazwa: 'Pokonaj niedźwiedzie',
        wymagane: 3
      }
    ],

    nagrody: {
      zloto: 50,
      doswiadczenie: 100
    }
  }

};

export default quests;
