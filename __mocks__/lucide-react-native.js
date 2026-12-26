// Jest cannot load the package's ES module build, so tests get an empty component for every icon.
const icons = {};

module.exports = new Proxy(icons, {
  get: (target, name) => {
    if (name === '__esModule') return true;
    if (!target[name]) {
      target[name] = () => null;
      target[name].displayName = String(name);
    }
    return target[name];
  },
});
