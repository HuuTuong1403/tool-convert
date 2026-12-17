import pretty from "pretty";
import { parse } from "node-html-parser";

export const modifyHtml = (html: string) => {
  const root = parse(html);
  const styleHead = root.querySelector('head > style[type="text/css"]');

  // Remove tag no have content
  const body = root.querySelector("body");

  if (!body) return html;

  const removeChildNodeNoHaveValue = (tagList: string[]) => {
    tagList.forEach((tag) => {
      const nodeList = body.querySelectorAll(tag);
      nodeList.forEach((node) => {
        const text = node.text.replace(/\s/g, "");
        if (text === "") {
          node.parentNode.removeChild(node);
        }
      });
    });
  };
  removeChildNodeNoHaveValue(["span", "a"]);

  // Remove clip style from all elements
  const removeClipStyle = () => {
    const allElements = body.querySelectorAll("*");
    allElements.forEach((element) => {
      const style = element.getAttribute("style");
      if (style && style.includes("clip:")) {
        const newStyle = style.replace(/clip:[^;]*;?/gi, "").trim();
        if (newStyle) {
          element.setAttribute("style", newStyle);
        } else {
          element.removeAttribute("style");
        }
      }
    });
  };
  removeClipStyle();

  // Check If One Page Has Width > Height, Add style to rotate page
  const awpageList = body.querySelectorAll(".awpage");
  let landscape = "";
  awpageList.forEach((item) => {
    const style = item.getAttribute("style");
    if (!style) return;
    const whSplit = style.split(" ");
    const width = Number(
      whSplit[0].slice(whSplit[0].indexOf(":") + 1, whSplit[0].indexOf("pt"))
    );
    const height = Number(
      whSplit[1].slice(whSplit[1].indexOf(":") + 1, whSplit[1].indexOf("pt"))
    );
    if (height < width) {
      if (!landscape) landscape = "@page rotate {size: A4 landscape;}";
      item.setAttribute("style", "width:792pt; height:550pt; page: rotate");
    } else if (height > width) {
      item.setAttribute("style", "width:595.45pt; height:841.7pt");
    }
  });

  if (!styleHead) return html;

  styleHead.innerHTML += "@page{margin:0;size:A4 portrait}";
  styleHead.innerHTML += landscape;
  styleHead.innerHTML = styleHead.innerHTML.replace(
    ".awpage { position: relative; border-top-color: black; border-top-style: solid; border-top-width: 1pt; border-right-color: black; border-right-style: solid; border-right-width: 1pt; border-bottom-color: black; border-bottom-style: solid; border-bottom-width: 1pt; border-left-color: black; border-left-style: solid; border-left-width: 1pt; margin-top: 10pt; margin-right: auto; margin-bottom: 10pt; margin-left: auto; overflow-x: hidden; overflow-y: hidden; }",
    ".awpage { position:relative; margin:0 auto; overflow:hidden; }"
  );

  styleHead.innerHTML = styleHead.innerHTML.replace(
    "@media print { body { margin-top: 0pt; margin-right: 0pt; margin-bottom: 0pt; margin-left: 0pt; padding-top: 0pt; padding-right: 0pt; padding-bottom: 0pt; padding-left: 0pt; }.awpage { page-break-after: always; margin-top: 0pt; margin-right: 0pt; margin-bottom: 0pt; margin-left: 0pt; padding-top: 0pt; padding-right: 0pt; padding-bottom: 0pt; padding-left: 0pt; } }",
    "@media print { body { margin: 0pt; padding: 0pt; } .awpage { page-break-after: always; margin: 0pt; padding: 0pt; } }"
  );

  styleHead.innerHTML = styleHead.innerHTML.replace(
    /@font-face[^{]*{([^{}]|{[^{}]*})*}/gi,
    ""
  );

  const htmlString = root.toString();
  const modifiedHtml = htmlString.replace(
    /({{)?\b(Emp|Insal)\w*_\w*\b(}})?/g,
    (match, prefix, word, suffix) => {
      if (prefix === "{{" && suffix === "}}") {
        return match;
      }
      return `{{${word}}}`;
    }
  );

  return pretty(modifiedHtml, { ocd: true });
};
