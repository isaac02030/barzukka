(function () {
  try {
    if (!localStorage.getItem("nexus_v2_token")) {
      location.replace("./" + location.search);
      return;
    }
  } catch (erro) {
    location.replace("./");
    return;
  }
  location.replace("hoje.html" + location.search);
})();
