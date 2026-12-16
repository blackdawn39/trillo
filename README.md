# Trillo

A responsive booking interface for hotels, flights, car rentals and tours, built with Sass and vanilla JavaScript.

**[View the live site](https://blackdawn39.github.io/trillo/)**

[![Hotel page on desktop](docs/desktop.jpg)](https://blackdawn39.github.io/trillo/)

![Flight, car rental and tours pages on a phone](docs/mobile.jpg)

This is a front-end demo. Flights, cars, prices and reviews are sample data, and no real bookings or payments are made.

## Features

- **Hotel:** photo gallery with a keyboard-friendly lightbox, guest reviews, and a booking dialog that calculates the total price
- **Flights:** search form, sorting by best, cheapest or fastest, and a nonstop filter
- **Car rental:** filter by car type, with prices calculated for the selected dates
- **Tours:** filter by category, and save tours for later
- **Account menu:** view and cancel bookings, and switch to dark mode
- **Saved in the browser:** bookings, saved tours, form entries and theme are kept in `localStorage`

It works on phones, tablets and desktops. Accessibility was part of the design: keyboard navigation, visible focus, text contrast aimed at WCAG AA, and support for reduced motion.

## Built with

- HTML and vanilla JavaScript, with no framework
- Sass (`@use` modules, mixins, BEM naming)
- CSS Grid, Flexbox and custom properties

## Run it locally

You need [Node.js](https://nodejs.org/).

```bash
git clone https://github.com/blackdawn39/trillo.git
cd trillo
npm install
npm start
```

The site opens at `http://localhost:5501`, and Sass recompiles whenever you save a file.

The page loads the compiled `sass/main.css`. After changing a `.scss` file, commit `main.css` as well, or the live site will not change.

## Project structure

```
index.html       All four pages
js/app.js        Routing, forms, filters, bookings and theme
sass/            Styles, split into partials, plus the compiled main.css
img/             Photos and icon sprites
docs/            Screenshots for this README
```

## Credits

- The original Trillo hotel page design and its assets come from [Jonas Schmedtmann](https://codingheroes.io/)'s *Advanced CSS and Sass* course. The flight, car rental and tours pages, dark mode and interactive features were added in this project.
- Car photos are from Wikimedia Commons, resized, under their own licences:

| Car | Photographer | Licence |
| --- | --- | --- |
| [Fiat 500](https://commons.wikimedia.org/wiki/File:Fiat_500_2016_%28Basic_Model%29.png) | RhysB2005 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| [Volkswagen Polo](https://commons.wikimedia.org/wiki/File:Volkswagen_Polo_VI_%282021%29_IMG_5665.jpg) | Alexander Migl | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| [Toyota RAV4](https://commons.wikimedia.org/wiki/File:TOYOTA_RAV4_%28XA50%29_China_%2818%29.jpg) | Dinkun Chen | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| [Peugeot 5008](https://commons.wikimedia.org/wiki/File:Peugeot_5008_II_2_China_2018-03-26.jpg) | Navigator84 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| [BMW 3 Series](https://commons.wikimedia.org/wiki/File:BMW_3_Series_%28G20%29_%2844519252434%29.jpg) | Rutger van der Maar | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| [Tesla Model 3](https://commons.wikimedia.org/wiki/File:Tesla_Model_3_%282023%29_Autofr%C3%BChling_Ulm_IMG_9282.jpg) | Alexander-93 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
