<!doctype html>
<html lang="{{lang}}"{{@rootAttr}}>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{{meta.title}}</title>
    <meta name="description" content="{{meta.description}}" />
    <link rel="canonical" href="{{@canonical}}" />
    {{@alternates}}
    <meta property="og:type" content="website" />
    <meta property="og:url" content="{{@canonical}}" />
    <meta property="og:title" content="{{meta.title}}" />
    <meta property="og:description" content="{{meta.ogDescription}}" />
    <meta property="og:image" content="{{@siteUrl}}apple-touch-icon.png" />
    <meta property="og:locale" content="{{ogLocale}}" />
    {{@ogAlternates}}
    <meta name="twitter:card" content="summary" />
    <meta name="theme-color" content="#86b7ea" />
    <link rel="icon" type="image/svg+xml" href="{{@base}}favicon.svg" />
    <link rel="apple-touch-icon" href="{{@base}}apple-touch-icon.png" />
    <link
      rel="preload"
      href="{{@base}}fonts/Geist-Variable.woff2"
      as="font"
      type="font/woff2"
      crossorigin
    />
    <link
      rel="preload"
      href="{{@base}}fonts/Newsreader.woff2"
      as="font"
      type="font/woff2"
      crossorigin
    />
    <link rel="stylesheet" href="{{@base}}styles.css" />
    {{@redirect}}
  </head>
