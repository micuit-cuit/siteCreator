function multiJoin(arr, number, def = "/") {
    if (arr.length <= number) return arr.join("/");
    let newArr = arr[0];
    for (let i = 1; i < number; i++) {
        newArr += "/" + arr[i];
    }
    newArr += def;
    return newArr;
}

module.exports = multiJoin;
