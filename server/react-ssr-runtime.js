"use strict";

const React = require("react");
const ReactDOMServer = require("react-dom/server");

module.exports = {
  createElement: React.createElement,
  renderToString: ReactDOMServer.renderToString
};
